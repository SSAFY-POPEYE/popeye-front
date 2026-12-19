import {
  computed,
  getCurrentScope,
  onScopeDispose,
  readonly,
  ref,
  toValue,
} from 'vue';
import { FAILURE_NOTICE_AFTER_MS } from '@/shared/config.js';

// 장애 안내 (docs/04-resilience.md 8절, docs/02-screens.md FN-11).
// 1단계(실패 직후): 기능이 자기 진행 문구를 보여준다. 예: "다시 시도하고 있어요. 화면을 그대로 두세요"
// 2단계(같은 작업이 30초 넘게 실패): 보던 화면 위에 아래 안내를 얹는다. 자동 재시도는 계속한다.
// 오프라인이면 30초를 기다리지 않고 "인터넷 연결을 확인해 주세요"를 보여준다.

/** 사용자가 어느 단계에 있는가. 그 밖의 조회는 LoadFailed를 쓴다 */
export const FAILURE_STAGE = Object.freeze({
  BEFORE_TICKET: 'before-ticket',
  WAITING: 'waiting',
  BEFORE_RESERVE: 'before-reserve',
  AFTER_RESERVE: 'after-reserve',
});

/**
 * 단계별 2단계 안내. title은 명세 문구, description과 tone은 시안
 * (PopupDetailFailing, QueueUnstable, ReserveUnstable, ReserveSubmitting).
 */
export const FAILURE_NOTICES = Object.freeze({
  [FAILURE_STAGE.BEFORE_TICKET]: {
    tone: 'error',
    title: '접속이 많아 번호표를 받지 못했어요',
    description: '화면을 그대로 두면 계속 시도할게요.',
  },
  // "내 번호는 그대로예요"는 연결 오류일 때만 쓴다 (06-open-questions C-3)
  [FAILURE_STAGE.WAITING]: {
    tone: 'warning',
    title: '연결이 불안정해요. 내 번호는 그대로예요',
    description: '화면을 그대로 두면 다시 연결할게요.',
  },
  [FAILURE_STAGE.BEFORE_RESERVE]: {
    tone: 'warning',
    title: '연결이 불안정해요. 아직 예약되지 않았어요',
    description: '남은 자리를 다시 불러오고 있어요. 남은 예약 시간은 계속 흘러요.',
  },
  [FAILURE_STAGE.AFTER_RESERVE]: {
    tone: 'warning',
    title: '예약 결과를 확인하고 있어요',
    description: '다시 누르지 않아도 돼요.',
  },
});

/** 시안이 없어 주의 색으로 정했다. 설명은 붙이지 않는다 (06-open-questions F) */
export const OFFLINE_NOTICE = Object.freeze({
  tone: 'warning',
  title: '인터넷 연결을 확인해 주세요',
  description: '',
});

/**
 * 연결이 끊겨 vue-query가 조회를 멈춘 동안인가.
 * vue-query는 offline 이벤트 뒤로 조회를 보내지 않고 멈춘다(networkMode 'online', 기본값).
 * 보내지 않으니 실패 횟수가 늘지 않는다. 그래서 멈춘 조회도 실패가 이어지는 작업으로 본다
 * (06-open-questions F-57). 연결이 돌아오면 vue-query가 멈춘 조회를 이어서 보낸다.
 * @param {{ fetchStatus: import('vue').Ref<string> }} query useQuery의 결과
 * @returns {boolean}
 */
export const isQueryPaused = (query) => query.fetchStatus.value === 'paused';

/**
 * 화면 조회(목록, 상세, 마이페이지 등)의 오프라인 안내. 지금 보려는 내용을 받지 못한 채 멈춰 있을 때만
 * 보여준다. 다른 쪽을 고르는 동안 앞 쪽 목록(placeholderData)이 남아 있어도 안내한다.
 * 이미 받은 내용을 다시 조회하다 멈춘 것이면 그대로 두고 안내를 얹지 않는다.
 * @param {{
 *   fetchStatus: import('vue').Ref<string>,
 *   data: import('vue').Ref<unknown>,
 *   isPlaceholderData: import('vue').Ref<boolean>,
 * }} query useQuery의 결과
 * @returns {import('vue').ComputedRef<typeof OFFLINE_NOTICE | null>}
 */
export const usePausedNotice = (query) => computed(() => {
  if (!isQueryPaused(query)) return null;
  const received = query.data.value !== undefined && !query.isPlaceholderData.value;
  return received ? null : OFFLINE_NOTICE;
});

/**
 * 브라우저가 알려 주는 연결 상태. 컴포넌트가 사라지면 이벤트를 뗀다.
 * @returns {Readonly<import('vue').Ref<boolean>>}
 */
export const useOnline = () => {
  const online = ref(navigator.onLine);
  const update = () => {
    online.value = navigator.onLine;
  };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  if (getCurrentScope()) {
    onScopeDispose(() => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    });
  }
  return readonly(online);
};

/**
 * 한 작업의 실패가 이어지는 시간을 재서 안내를 고른다.
 * 재시도 루프의 onRetry에서 markFailed를, 성공했을 때 markSucceeded를 부른다.
 * @param {import('vue').MaybeRefOrGetter<string>} stage FAILURE_STAGE의 값
 */
export const useFailureNotice = (stage) => {
  const online = useOnline();
  const failing = ref(false);
  const longFailing = ref(false);
  let timer = null;

  const stopTimer = () => {
    clearTimeout(timer);
    timer = null;
  };

  /** 실패했다. 처음 실패한 때부터 30초를 잰다 */
  const markFailed = () => {
    if (failing.value) return;
    failing.value = true;
    timer = setTimeout(() => {
      longFailing.value = true;
    }, FAILURE_NOTICE_AFTER_MS);
  };

  /** 성공했다. 안내를 지운다 */
  const markSucceeded = () => {
    stopTimer();
    failing.value = false;
    longFailing.value = false;
  };

  if (getCurrentScope()) onScopeDispose(stopTimer);

  /** 지금 보여줄 안내. 없으면 null */
  const notice = computed(() => {
    if (!failing.value) return null;
    if (!online.value) return OFFLINE_NOTICE;
    if (!longFailing.value) return null;
    return FAILURE_NOTICES[toValue(stage)] ?? null;
  });

  return {
    /** 실패가 이어지는 중인가. 1단계 진행 문구를 보여줄 때 쓴다 */
    failing: readonly(failing),
    notice,
    markFailed,
    markSucceeded,
  };
};
