import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  toValue,
} from 'vue';
import { useQueryClient } from '@tanstack/vue-query';
import {
  API,
  getMyStatus,
  getServerTime,
  issueTicket,
} from '@/shared/api/endpoints.js';
import { ERROR_ACTION, UNKNOWN_ERROR_MESSAGE, resolveError } from '@/shared/api/errors.js';
import { isRetryableFor, retryUntilDone } from '@/shared/api/retryPolicy.js';
import { serverClock } from '@/shared/time/serverClock.js';
import { FAILURE_STAGE, useFailureNotice } from '@/shared/ui/failureNotice.js';

// FN-05 줄 서기와 다시 줄 서기 (docs/02-screens.md, docs/04-resilience.md 1·3·6절).
// 상세의 "줄 서기"와 대기 화면의 "다시 줄 서기"가 같이 쓴다. 이동은 부른 쪽이 정한다.
// - 누르는 즉시 잠그고 첫 요청을 기다리지 않고 보낸다 (CLAUDE.md 규칙 1·2).
// - 502·503·504·500·시간 초과·끊김은 같은 요청을 횟수 제한 없이 다시 보낸다. 서버가 같은 번호표를 준다.
// - 받은 내 상태는 ['me', popupId] 캐시에 넣는다. 대기 화면은 이 값을 API-06 없이 쓴다 (04 6절).

/** 서버가 거절해서 다시 보내는 중 (시안 PopupDetailIssuing, FN-05 503 줄) */
const SERVER_BUSY_NOTICE = Object.freeze({
  tone: 'warning',
  title: '접속이 많아 다시 시도하고 있어요',
  description: '화면을 그대로 두세요.',
});

/** 응답을 받지 못해서 다시 보내는 중 (FN-05 시간 초과·끊김 줄의 문구를 제목과 설명으로 나눔) */
const NO_RESPONSE_NOTICE = Object.freeze({
  tone: 'warning',
  title: '다시 시도하고 있어요',
  description: '화면을 그대로 두세요.',
});

/** 번호표를 받은 성공 code (03-api API-07) */
const TICKET_CODES = ['QUEUE_WAITING', 'QUEUE_READY'];

/**
 * API-07을 반복하지 않고 API-06으로 내 상태를 확인할 실패 (03-api 4절).
 * 표에 없는 4xx도 흐름 안이라 같은 방법으로 확인한다 (resolveError의 inFlow).
 */
const RECHECK_CODES = [
  'ALREADY_ENTERED',
  'ALREADY_RESERVED',
  'QUEUE_TICKET_CHANGED',
  'TURN_MISSED',
  'ENTRY_EXPIRED',
];

/**
 * @param {import('vue').MaybeRefOrGetter<string>} popupId
 */
export const useJoinQueue = (popupId) => {
  const queryClient = useQueryClient();
  const joining = ref(false);
  /** 마지막 실패가 서버 거절(server)인지 응답 없음(no-response)인지 */
  const lastFailure = ref('server');
  /** 다시 보내지 않는 실패의 문구 (오류 띠) */
  const message = ref('');

  const {
    failing,
    notice: longNotice,
    markFailed,
    markSucceeded,
  } = useFailureNotice(FAILURE_STAGE.BEFORE_TICKET);

  /** 지금 보여줄 안내 띠. 30초가 넘었거나 오프라인이면 FN-11 안내, 그 전에는 다시 시도하는 중 */
  const notice = computed(() => {
    if (longNotice.value) return longNotice.value;
    if (!failing.value) return null;
    return lastFailure.value === 'server' ? SERVER_BUSY_NOTICE : NO_RESPONSE_NOTICE;
  });

  const inFlight = { controller: null };
  if (getCurrentScope()) onScopeDispose(() => inFlight.controller?.abort());

  const onRetry = (error) => {
    lastFailure.value = error?.kind === 'http' ? 'server' : 'no-response';
    markFailed();
  };

  const save = (id, response) => {
    queryClient.setQueryData(['me', id], response);
    return response;
  };

  /** API-06으로 내 상태를 확인해 캐시에 넣는다. 흐름 조회라 실패하면 다시 조회한다 */
  const recheck = async (id, signal) => {
    const response = await retryUntilDone(() => getMyStatus(id, { signal }), {
      shouldRetry: (error) => isRetryableFor(API.MY_STATUS.type, error),
      signal,
      onRetry,
    });
    markSucceeded();
    if (response.code === 'NOT_QUEUED') message.value = UNKNOWN_ERROR_MESSAGE;
    return save(id, response);
  };

  /** 다시 보내지 않는 실패. 내 상태를 돌려주거나, 문구를 남기고 null */
  const handleFailure = async (error, id, signal) => {
    const resolved = resolveError(error, { inFlow: true });
    if (resolved.action === ERROR_ACTION.GO_LOGIN) return null;
    if (RECHECK_CODES.includes(error?.code) || resolved.action === ERROR_ACTION.RECHECK_MY_STATUS) {
      try {
        return await recheck(id, signal);
      } catch {
        if (!signal.aborted) message.value = UNKNOWN_ERROR_MESSAGE;
        return null;
      }
    }
    // 오픈 전: 서버 시각을 다시 맞춘다. 아직 전이면 상자가 남은 시간으로 돌아간다
    if (error?.code === 'QUEUE_NOT_OPEN') serverClock.sync(getServerTime);
    message.value = resolved.message ?? UNKNOWN_ERROR_MESSAGE;
    return null;
  };

  /**
   * 번호표를 받는다. 성공하면 내 상태({ code, data })를 돌려주고 잠금은 그대로 둔다
   * (부른 쪽이 화면을 옮기거나 release로 푼다). 실패하면 문구를 남기고 잠금을 풀고 null.
   * @param {{ requeueFromTicketId?: string }} [params] 다시 줄 설 때만 이전 ticketId (A-8)
   * @returns {Promise<{
   *   code: string,
   *   data: import('@/shared/api/endpoints.js').MyStatusData,
   * }|null>}
   */
  const join = async ({ requeueFromTicketId } = {}) => {
    if (joining.value) return null;
    // 누르는 순간 잠근다. 첫 요청에는 지연도 지터도 없다
    joining.value = true;
    message.value = '';
    const controller = new AbortController();
    inFlight.controller = controller;
    const id = toValue(popupId);
    const { signal } = controller;

    try {
      const response = await retryUntilDone(
        () => issueTicket(id, { requeueFromTicketId }, { signal }),
        {
          shouldRetry: (error) => isRetryableFor(API.QUEUE_TICKET.type, error),
          signal,
          onRetry,
        },
      );
      markSucceeded();
      if (TICKET_CODES.includes(response.code) && response.data?.ticket) return save(id, response);
      // 성공 code가 예상과 다르면 data를 믿지 않고 내 상태로 확인한다 (docs/04-resilience.md 12절)
      return await recheck(id, signal);
    } catch (error) {
      if (signal.aborted) return null;
      markSucceeded();
      const result = await handleFailure(error, id, signal);
      if (!result) joining.value = false;
      return result;
    } finally {
      if (inFlight.controller === controller) inFlight.controller = null;
    }
  };

  /** 화면에 남을 때 잠금을 푼다 */
  const release = () => {
    joining.value = false;
  };

  return {
    joining,
    notice,
    message,
    join,
    release,
  };
};
