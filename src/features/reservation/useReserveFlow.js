import {
  computed,
  getCurrentScope,
  nextTick,
  onScopeDispose,
  ref,
  toValue,
  watch,
} from 'vue';
import { useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import {
  API,
  getMyStatus,
  getServerTime,
  getTimeSlots,
  startEntry,
} from '@/shared/api/endpoints.js';
import { resolveMyStatus } from '@/shared/api/myStatus.js';
import { dataWithCode, popupDetailQuery } from '@/shared/api/queryData.js';
import { isRetryableFor, retryUntilDone } from '@/shared/api/retryPolicy.js';
import { useEntryStore } from '@/shared/auth/entryStore.js';
import { MY_STATUS_REUSE_MS, RESERVE_LIMIT_SEC } from '@/shared/config.js';
import { serverClock } from '@/shared/time/serverClock.js';
import { useServerNow } from '@/shared/time/useServerNow.js';
import { FAILURE_STAGE, isQueryPaused, useFailureNotice } from '@/shared/ui/failureNotice.js';

// 예약 화면의 흐름 (docs/02-screens.md FN-08·FN-09, docs/04-resilience.md 7절).
//
// 예약 화면에 들어옴
//  ├─ 내 상태(['me', popupId]). 대기 화면이 방금 넣은 입장 응답이 있으면 그대로 쓴다 (MY_STATUS_REUSE_MS 안)
//  │   없거나 오래됐으면 API-06. ENTRY_GRANTED가 아니면 code에 맞는 화면으로 보낸다 (CLAUDE.md 규칙 10)
//  ├─ API-11로 시간대와 남은 자리. 409 POPUP_SOLD_OUT이면 매진 안내
//  └─ 시간대 목록이 처음 화면에 나온 직후 API-10을 부르고 expiresAt으로 남은 시간을 보여준다
// 남은 시간은 서버 시각으로 계산하고, 만료의 최종 판단은 서버가 한다 (CLAUDE.md 규칙 6).

/** 이 화면에서 보여줄 수 있는 내 상태. ENTRY_EXPIRED는 이 화면에 있는 동안 만료된 경우만 */
const STAYING_CODES = ['ENTRY_GRANTED', 'ENTRY_EXPIRED'];

/** 내 상태를 처음 받기 전에 실패가 이어질 때의 안내 (06-open-questions F-38과 같은 문구) */
const RECONNECTING_NOTICE = Object.freeze({
  tone: 'warning',
  title: '다시 연결하고 있어요',
  description: '화면을 그대로 두세요.',
});

/**
 * @typedef {'checking'|'choosing'|'sold-out'|'leaving'} ReservePhase
 * checking: 내 상태를 처음 확인하는 중. leaving: 다른 화면으로 옮기는 중
 */

/**
 * @param {import('vue').MaybeRefOrGetter<string>} popupId
 */
export const useReserveFlow = (popupId) => {
  const router = useRouter();
  const entryStore = useEntryStore();

  // 예약 화면에 들어올 때 서버 시각을 다시 맞춘다 (04 5절)
  watch(() => toValue(popupId), () => {
    serverClock.sync(getServerTime);
  }, { immediate: true });
  const serverNow = useServerNow();

  /** 결과를 모르는 예약 제출이 있는 동안 true. useReserveSubmit이 켜고 끈다 */
  const holding = ref(false);

  // 내 상태 (API-06). 흐름 조회라 실패하면 queryClient 기본값대로 다시 조회하고 마지막 값을 둔다
  const me = useQuery({
    queryKey: ['me', popupId],
    queryFn: ({ signal }) => getMyStatus(toValue(popupId), { signal }),
    staleTime: MY_STATUS_REUSE_MS,
  });

  const meCode = computed(() => me.data.value?.code ?? null);

  /** 입장 정보 (API-09의 data). 입장 토큰이 없으면 응답을 믿지 않는다 */
  const entry = computed(() => {
    if (meCode.value !== 'ENTRY_GRANTED') return null;
    const value = me.data.value?.data?.entry;
    return typeof value?.entryToken === 'string' ? value : null;
  });

  /** 이 화면에서 입장한 상태를 한 번이라도 봤는가. 처음부터 만료면 상세로 보낸다 */
  const wasGranted = ref(false);

  // 새로고침으로 들어와도 API-06이 준 입장 토큰으로 X-Entry-Token을 붙인다 (04 7절)
  watch(entry, (value) => {
    if (!value) return;
    wasGranted.value = true;
    if (entryStore.popupId !== toValue(popupId) || entryStore.entryToken !== value.entryToken) {
      entryStore.save(toValue(popupId), value);
    }
  }, { immediate: true });

  const hasEntryToken = computed(() => {
    return entryStore.popupId === toValue(popupId) && typeof entryStore.entryToken === 'string';
  });

  // 매진 (API-11 또는 API-12의 409 POPUP_SOLD_OUT). 매진되면 시간대를 더 조회하지 않는다
  const soldOut = ref(false);
  const markSoldOut = () => {
    soldOut.value = true;
  };

  /** @type {import('vue').ComputedRef<ReservePhase>} */
  const phase = computed(() => {
    if (!me.data.value) return 'checking';
    const staying = STAYING_CODES.includes(meCode.value)
      && (entry.value !== null || (meCode.value === 'ENTRY_EXPIRED' && wasGranted.value));
    if (!staying) return 'leaving';
    return soldOut.value ? 'sold-out' : 'choosing';
  });

  // 시간대와 남은 자리 (API-11). 입장 토큰이 있고 입장한 상태로 고르는 중일 때만.
  // 흐름 조회라 실패하면 다시 조회하고 받은 목록을 지우지 않는다
  const slots = useQuery({
    queryKey: ['time-slots', popupId],
    queryFn: ({ signal }) => getTimeSlots(toValue(popupId), { signal })
      .then(dataWithCode(API.TIME_SLOTS, 'TIME_SLOT_LIST')),
    enabled: computed(() => {
      return hasEntryToken.value && entry.value !== null && phase.value === 'choosing';
    }),
  });

  /** @type {import('vue').ComputedRef<import('@/shared/api/endpoints.js').TimeSlot[]>} */
  const timeSlots = computed(() => {
    const list = slots.data.value?.timeSlots;
    return Array.isArray(list) ? list : [];
  });

  const maxCompanions = computed(() => {
    const value = slots.data.value?.maxCompanions;
    return Number.isInteger(value) ? value : null;
  });

  // 받은 목록이 모두 마감이어도 매진으로 본다 (서버는 이때 409를 주기로 했다)
  watch(timeSlots, (list) => {
    if (list.length > 0 && list.every((timeSlot) => timeSlot.status === 'SOLD_OUT')) markSoldOut();
  });

  // 팝업 이름과 장소 (API-04). 상세에서 받아 둔 캐시를 쓰고, 없으면 머리말과 함께 한 번만 부른다
  const popup = useQuery({
    ...popupDetailQuery(popupId),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  const recheck = () => me.refetch();

  // 다시 보내지 않는 실패. 매진이면 매진 안내, 입장 권한 문제나 모르는 실패면 내 상태로 다시 확인한다
  // (04 12절). 401은 http.js의 onUnauthorized가 로그인 화면으로 보낸다
  watch(slots.error, (error) => {
    if (!error || isRetryableFor(API.TIME_SLOTS.type, error) || error.status === 401) return;
    if (error.code === 'POPUP_SOLD_OUT') {
      markSoldOut();
      return;
    }
    recheck();
  });

  // 내 상태를 한 번도 받지 못했는데 다시 보내지 않는 실패(없는 팝업 등)면 상세로 보낸다
  watch(me.error, (error) => {
    if (!error || me.data.value) return;
    if (isRetryableFor(API.MY_STATUS.type, error) || error.status === 401) return;
    router.replace({ name: 'popup-detail', params: { popupId: toValue(popupId) } });
  });

  // 이 화면이 아닌 상태면 그 화면으로 보낸다. 뒤로 가기로 다시 오지 않게 replace.
  // 보낸 예약의 결과를 확인하는 중이면 미룬다. 단, 예약이 확정됐으면 바로 완료 화면으로 간다
  watch([phase, holding], ([value, hold]) => {
    if (value !== 'leaving') return;
    if (hold && meCode.value !== 'RESERVATION_CONFIRMED') return;
    const resolved = resolveMyStatus(me.data.value, toValue(popupId));
    const location = STAYING_CODES.includes(meCode.value)
      ? { name: 'popup-detail', params: { popupId: toValue(popupId) } }
      : resolved.location;
    router.replace(location);
  }, { immediate: true });

  // 예약 제한 시간 (API-10의 응답, 또는 API-06의 entry). 나중에 받은 값을 쓴다
  const limit = ref({ startedAt: null, expiresAt: null });
  const takeLimit = (value) => {
    if (typeof value?.expiresAt !== 'string') return;
    limit.value = { startedAt: value.startedAt ?? null, expiresAt: value.expiresAt };
  };
  watch(entry, takeLimit, { immediate: true });

  // 제한 시간 시작 (API-10). 같은 결과를 주는 변경이라 실패하면 같은 요청을 다시 보낸다.
  // 여러 번 불러도 서버가 기한을 늘리지 않는다
  const startFailing = ref(false);
  const start = { promise: null, controller: null, requested: false };
  if (getCurrentScope()) onScopeDispose(() => start.controller?.abort());

  /**
   * API-10을 부른다. 이미 부르는 중이면 그 요청을 기다린다. 실패해도 던지지 않는다.
   * @returns {Promise<boolean>} 시작 시각을 받았는가
   */
  const ensureStarted = () => {
    if (start.promise) return start.promise;
    const id = toValue(popupId);
    const controller = new AbortController();
    start.controller = controller;
    const { signal } = controller;
    start.promise = retryUntilDone(() => startEntry(id, { signal }), {
      shouldRetry: (error) => isRetryableFor(API.ENTRY_START.type, error),
      signal,
      onRetry: () => {
        startFailing.value = true;
      },
    })
      .then((response) => {
        if (response.code === 'ENTRY_STARTED' && typeof response.data?.expiresAt === 'string') {
          takeLimit(response.data);
          return true;
        }
        // 성공 code가 예상과 다르면 data를 믿지 않고 내 상태로 확인한다 (04 12절)
        recheck();
        return false;
      })
      .catch((error) => {
        // 만료, 입장하지 않음, 없는 팝업. 내 상태로 다시 확인해 맞는 화면으로 보낸다
        if (!signal.aborted && error?.status !== 401) recheck();
        return false;
      })
      .finally(() => {
        startFailing.value = false;
        start.promise = null;
        if (start.controller === controller) start.controller = null;
      });
    return start.promise;
  };

  // "예약 화면이 다 그려졌다"는 시간대 목록이 처음 화면에 나온 때다 (06-open-questions C-8)
  watch(
    () => phase.value === 'choosing' && timeSlots.value.length > 0,
    (drawn) => {
      if (!drawn || start.requested) return;
      start.requested = true;
      nextTick(ensureStarted);
    },
    { immediate: true },
  );

  /** 막대의 기준. 서버가 준 시작과 종료의 차이, 모르면 5분 */
  const totalMs = computed(() => {
    const startedAtMs = Date.parse(limit.value.startedAt ?? '');
    const expiresAtMs = Date.parse(limit.value.expiresAt ?? '');
    const total = expiresAtMs - startedAtMs;
    return Number.isNaN(total) || total <= 0 ? RESERVE_LIMIT_SEC * 1000 : total;
  });

  /**
   * 남은 시간(밀리초). 시작 전이면 null. serverNow는 1초마다 바뀌어 최대 1초 늦을 수 있으므로
   * 시작 직후 제한 시간보다 길게("05:01") 보이지 않게 기준으로 자른다
   */
  const remainingMs = computed(() => {
    const expiresAtMs = Date.parse(limit.value.expiresAt ?? '');
    if (Number.isNaN(expiresAtMs)) return null;
    return Math.min(totalMs.value, Math.max(0, expiresAtMs - serverNow.value));
  });

  // 시작 응답을 못 받았는데 autoStartsAt이 지났으면 서버는 이미 세고 있다. API-06으로 기한을 받는다
  const autoStart = { checked: false };
  watch(serverNow, (now) => {
    if (limit.value.expiresAt || autoStart.checked || !entry.value) return;
    const autoStartsAtMs = Date.parse(entry.value.autoStartsAt ?? '');
    if (Number.isNaN(autoStartsAtMs) || now < autoStartsAtMs) return;
    autoStart.checked = true;
    recheck();
  });

  // 화면의 0초는 안내일 뿐이다. 0초가 되면 서버에 한 번 물어 만료를 확정한다 (04 5절).
  // 서버가 아직 유효하다며 늦은 기한을 주면 남은 시간이 다시 생겨 창이 사라진다
  const timeUp = computed(() => remainingMs.value === 0);
  watch(timeUp, (value) => {
    if (value) recheck();
  });

  /** 제출이 서버에서 만료로 확정됐다 (API-12의 ENTRY_EXPIRED 뒤 확정 예약 없음) */
  const expiredMarked = ref(false);
  const markExpired = () => {
    expiredMarked.value = true;
  };

  /** 시간 만료 창. 결과를 확인하는 중이면 그 문구가 먼저다 (04 7절). 매진이면 띄우지 않는다 */
  const expired = computed(() => {
    if (holding.value || phase.value !== 'choosing') return false;
    return expiredMarked.value || timeUp.value || meCode.value === 'ENTRY_EXPIRED';
  });

  // 장애 안내 (FN-11 "예약 버튼을 누르기 전"). 내 상태, 시간대, 제한 시간 시작을 다시 보내는 동안.
  // 다시 보내지 않는 실패(매진 409 등)는 실패 횟수가 남아도 오류 상태라 넣지 않는다.
  // 연결이 끊겨 조회가 멈춘 동안도 실패로 본다 (F-57)
  const connection = useFailureNotice(FAILURE_STAGE.BEFORE_RESERVE);
  const retrying = (query) => (query.failureCount.value > 0 && !query.isError.value)
    || isQueryPaused(query);
  const connectionFailing = computed(() => {
    return retrying(me) || retrying(slots) || startFailing.value;
  });
  watch(connectionFailing, (value) => {
    if (value) {
      connection.markFailed();
    } else {
      connection.markSucceeded();
    }
  }, { immediate: true });

  /**
   * 맨 위 안내 띠. 30초가 넘었거나 오프라인이면 FN-11, 보여줄 목록이 아직 없으면 다시 연결 안내.
   * 보낸 예약의 결과를 확인하는 동안에는 띄우지 않는다. 예약하기 버튼 위의 "예약 결과를 확인하고 있어요"가
   * 먼저다 (04 4절). "아직 예약되지 않았어요"와 함께 보이면 서로 어긋난다 (06-open-questions F-59)
   */
  const notice = computed(() => {
    if (phase.value === 'leaving' || holding.value) return null;
    if (connection.notice.value) return connection.notice.value;
    const nothingToShow = phase.value === 'checking' || timeSlots.value.length === 0;
    return connection.failing.value && nothingToShow ? RECONNECTING_NOTICE : null;
  });

  return {
    phase,
    holding,
    popup: popup.data,
    timeSlots,
    maxCompanions,
    soldOut,
    remainingMs,
    totalMs,
    expired,
    notice,
    markSoldOut,
    markExpired,
    ensureStarted,
    recheck,
    refetchTimeSlots: () => slots.refetch(),
  };
};
