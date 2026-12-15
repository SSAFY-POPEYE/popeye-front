import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  toValue,
  watch,
} from 'vue';
import { useRouter } from 'vue-router';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import {
  API,
  enter,
  getMyStatus,
  getQueueStatus,
} from '@/shared/api/endpoints.js';
import { ERROR_ACTION, resolveError } from '@/shared/api/errors.js';
import { ApiError } from '@/shared/api/http.js';
import { resolveMyStatus } from '@/shared/api/myStatus.js';
import { isRetryableFor, retryUntilDone } from '@/shared/api/retryPolicy.js';
import { useEntryStore } from '@/shared/auth/entryStore.js';
import { MY_STATUS_REUSE_MS, QUEUE_POLL_MS } from '@/shared/config.js';
import { FAILURE_STAGE, isQueryPaused, useFailureNotice } from '@/shared/ui/failureNotice.js';

// 대기 화면의 흐름 (docs/02-screens.md FN-06·FN-07, docs/04-resilience.md 6절).
// features/queue는 다른 기능 폴더를 불러오지 않는다 (개선 후보 P1).
//
// 대기 화면에 들어옴
//  ├─ 줄 서기로 방금 받은 내 상태(['me', popupId])가 있으면 그대로 쓴다 (MY_STATUS_REUSE_MS 안)
//  └─ 없거나 오래됐으면 API-06으로 확인하고 code에 맞는 화면으로 보낸다 (CLAUDE.md 규칙 10)
// QUEUE_WAITING인 동안 QUEUE_POLL_MS마다 API-08. 내 번호에 닿으면 API-09를 한 번만 보낸다.
// 화면의 번호 비교는 입장 요청을 보내는 계기일 뿐이다. 예약 화면은 API-09의 응답으로만 연다 (규칙 9).

/** 이 화면에 머무는 내 상태 */
const STAYING_CODES = ['QUEUE_WAITING', 'QUEUE_READY', 'TURN_MISSED'];

/**
 * @typedef {'checking'|'waiting'|'entering'|'passed'|'leaving'} QueuePhase
 * checking: 내 상태를 처음 확인하는 중. leaving: 다른 화면으로 옮기는 중
 */

/**
 * @param {import('vue').MaybeRefOrGetter<string>} popupId
 */
export const useQueueFlow = (popupId) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const entryStore = useEntryStore();

  // 내 상태 (API-06). 흐름 조회라 실패하면 queryClient 기본값대로 다시 조회하고 마지막 값을 둔다
  const me = useQuery({
    queryKey: ['me', popupId],
    queryFn: ({ signal }) => getMyStatus(toValue(popupId), { signal }),
    staleTime: MY_STATUS_REUSE_MS,
  });

  const resolved = computed(() => {
    if (!me.data.value) return null;
    return resolveMyStatus(me.data.value, toValue(popupId));
  });

  /** 내 번호표. 이 화면에 머무는 상태인데 번호표가 없으면 응답을 믿지 않는다 */
  const ticket = computed(() => {
    const value = me.data.value?.data?.ticket;
    return typeof value?.ticketId === 'string' && Number.isInteger(value.number) ? value : null;
  });

  const entering = ref(false);

  /** @type {import('vue').ComputedRef<QueuePhase>} */
  const phase = computed(() => {
    if (!resolved.value) return 'checking';
    const { code, known } = resolved.value;
    if (!known || !STAYING_CODES.includes(code) || !ticket.value) return 'leaving';
    if (code === 'TURN_MISSED') return 'passed';
    if (code === 'QUEUE_READY' || entering.value) return 'entering';
    return 'waiting';
  });

  // 내 상태를 한 번도 받지 못했는데 다시 보내지 않는 실패(없는 팝업 등)면 상세로 보낸다.
  // 401은 http.js의 onUnauthorized가 로그인 화면으로 보낸다
  watch(me.error, (error) => {
    if (!error || me.data.value) return;
    if (isRetryableFor(API.MY_STATUS.type, error) || error.status === 401) return;
    router.replace({ name: 'popup-detail', params: { popupId: toValue(popupId) } });
  });

  // 이 화면이 아닌 상태면 그 화면으로 보낸다. 뒤로 가기로 다시 오지 않게 replace
  watch(phase, (value) => {
    if (value !== 'leaving') return;
    const location = STAYING_CODES.includes(resolved.value.code)
      ? { name: 'popup-detail', params: { popupId: toValue(popupId) } }
      : resolved.value.location;
    router.replace(location);
  }, { immediate: true });

  // 현재 입장 번호 (API-08). 누구에게나 같은 요청이다 (규칙 8, getQueueStatus가 지킨다).
  // 대기 중에만 QUEUE_POLL_MS마다 조회한다. 번호 지나감 화면은 한 번만 조회해 현재 번호를 보여준다.
  // 탭이 가려지면 멈추고 돌아오면 바로 조회한다 (vue-query 기본, 06-open-questions C-5).
  const queueStatus = useQuery({
    queryKey: ['queue-status', popupId],
    queryFn: ({ signal }) => getQueueStatus(toValue(popupId), { signal }).then((response) => {
      if (response.code === 'QUEUE_STATUS' && Number.isInteger(response.data?.currentEntryNumber)) {
        return response.data;
      }
      throw new ApiError({
        kind: 'http',
        status: response.status,
        code: response.code,
        apiId: API.QUEUE_STATUS.id,
        requestType: API.QUEUE_STATUS.type,
      });
    }),
    enabled: computed(() => phase.value === 'waiting' || phase.value === 'passed'),
    refetchInterval: computed(() => (phase.value === 'waiting' ? QUEUE_POLL_MS : false)),
  });

  // 진행 막대의 시작점. 번호표가 바뀌면(다시 줄 서기) 다시 잡는다
  const startNumber = ref(null);
  watch(() => ticket.value?.ticketId, () => {
    startNumber.value = null;
  });
  watch(() => queueStatus.data.value?.currentEntryNumber, (value) => {
    if (startNumber.value === null && Number.isInteger(value)) startNumber.value = value;
  }, { immediate: true });

  // 장애 안내 (FN-11 "대기 중"). 내 상태나 현재 번호 조회가 실패하는 동안, 그리고 입장 요청이 실패하는 동안.
  // 연결이 끊겨 조회가 멈춘 동안도 실패로 본다 (F-57)
  const connection = useFailureNotice(FAILURE_STAGE.WAITING);
  const entryFailure = useFailureNotice(FAILURE_STAGE.WAITING);
  const connectionFailing = computed(() => {
    return me.failureCount.value > 0 || queueStatus.failureCount.value > 0
      || isQueryPaused(me) || isQueryPaused(queueStatus);
  });
  watch(connectionFailing, (value) => {
    if (value) {
      connection.markFailed();
    } else {
      connection.markSucceeded();
    }
  }, { immediate: true });

  const notice = computed(() => connection.notice.value ?? entryFailure.notice.value);
  const reconnecting = computed(() => connection.failing.value || entryFailure.failing.value);

  // 입장 (API-09). 한 번에 하나만, 자동 시도는 QUEUE_POLL_MS에 한 번 이하
  const inFlight = { controller: null, lastAttemptAt: -Infinity, timer: null };
  if (getCurrentScope()) {
    onScopeDispose(() => {
      inFlight.controller?.abort();
      clearTimeout(inFlight.timer);
    });
  }

  const recheck = () => {
    me.refetch();
  };

  const requestEntry = async () => {
    const id = toValue(popupId);
    const { ticketId } = ticket.value;
    entering.value = true;
    inFlight.lastAttemptAt = performance.now();
    const controller = new AbortController();
    inFlight.controller = controller;
    const { signal } = controller;

    try {
      const response = await retryUntilDone(() => enter(id, ticketId, { signal }), {
        shouldRetry: (error) => isRetryableFor(API.ENTRY.type, error),
        signal,
        onRetry: entryFailure.markFailed,
      });
      entryFailure.markSucceeded();
      if (response.code === 'ENTRY_GRANTED' && typeof response.data?.entryToken === 'string') {
        entryStore.save(id, response.data);
        // 예약 화면이 들어오자마자 API-06을 또 부르지 않게 내 상태를 입장함으로 바꿔 둔다 (04 7절)
        queryClient.setQueryData(['me', id], {
          code: 'ENTRY_GRANTED',
          data: {
            popupId: id,
            ticket: ticket.value,
            entry: response.data,
            reservationId: null,
            serverTime: response.data.serverTime,
          },
        });
        router.replace({ name: 'reserve', params: { popupId: id } });
        return;
      }
      const reservationId = response.data?.reservationId;
      if (response.code === 'RESERVATION_CONFIRMED' && typeof reservationId === 'string') {
        router.replace({ name: 'reservation-complete', params: { reservationId } });
        return;
      }
      // 성공 code가 예상과 다르면 data를 믿지 않고 내 상태로 확인한다 (04 12절)
      entering.value = false;
      recheck();
    } catch (error) {
      if (signal.aborted) return;
      entryFailure.markSucceeded();
      entering.value = false;
      // 차례가 아직이면 대기 화면 그대로. 다음 조회에서 조건이 맞으면 다시 요청한다
      if (error?.code === 'NOT_YOUR_TURN') return;
      if (resolveError(error, { inFlow: true }).action === ERROR_ACTION.GO_LOGIN) return;
      // TURN_MISSED, NO_TICKET, QUEUE_TICKET_CHANGED, ENTRY_EXPIRED, 표에 없는 4xx
      recheck();
    } finally {
      if (inFlight.controller === controller) inFlight.controller = null;
    }
  };

  const tryEnter = () => {
    if (entering.value || !ticket.value) return;
    const ready = resolved.value?.code === 'QUEUE_READY';
    const current = queueStatus.data.value?.currentEntryNumber;
    const reached = phase.value === 'waiting'
      && Number.isInteger(current)
      && current >= ticket.value.number;
    if (!ready && !reached) return;
    const wait = QUEUE_POLL_MS - (performance.now() - inFlight.lastAttemptAt);
    if (wait > 0) {
      clearTimeout(inFlight.timer);
      inFlight.timer = setTimeout(tryEnter, wait);
      return;
    }
    requestEntry();
  };

  watch(
    [
      () => resolved.value?.code,
      () => me.dataUpdatedAt.value,
      () => queueStatus.data.value?.observedAt,
    ],
    tryEnter,
    { immediate: true },
  );

  return {
    phase,
    ticket,
    queueStatus: queueStatus.data,
    startNumber,
    notice,
    reconnecting,
  };
};
