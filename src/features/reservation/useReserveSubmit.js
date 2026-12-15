import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  toValue,
} from 'vue';
import { useRouter } from 'vue-router';
import { useQueryClient } from '@tanstack/vue-query';
import { API, getMyStatus, reserve } from '@/shared/api/endpoints.js';
import { UNKNOWN_ERROR_MESSAGE } from '@/shared/api/errors.js';
import {
  isRetryable,
  isRetryableFor,
  retryDelayMs,
  retryUntilDone,
  waitForRetry,
} from '@/shared/api/retryPolicy.js';
import { useEntryStore } from '@/shared/auth/entryStore.js';
import { FAILURE_STAGE, useFailureNotice } from '@/shared/ui/failureNotice.js';

// 예약 제출과 결과 확인 (docs/02-screens.md FN-08, docs/04-resilience.md 4절).
// - 누르는 순간 잠그고, 키(Idempotency-Key)를 만들어 고른 시간대와 함께 기억한다.
// - 같은 제출의 재시도는 같은 키와 같은 slotId로만 보낸다. 새 키로 다시 예약하지 않는다 (CLAUDE.md 규칙 5).
// - 시간 초과는 실패가 아니다. 서버가 처리했을 수 있으므로 API-06과 같은 키의 API-12로 결과를 확인한다.
// - 서버가 저장을 끝냈다는 응답(201, 200, API-06의 RESERVATION_CONFIRMED)을 받은 뒤에만 완료 화면으로 간다.

/** 서버가 거절해서 같은 키로 다시 보내는 중 (FN-08 503 줄, 06-open-questions F-34와 같은 설명) */
const SERVER_BUSY_NOTICE = Object.freeze({
  tone: 'warning',
  title: '접속이 많아 다시 시도하고 있어요',
  description: '화면을 그대로 두세요.',
});

/** 결과를 모르는 동안 (FN-08 시간 초과 줄, 시안 ReserveSubmitting) */
const CONFIRMING_NOTICE = Object.freeze({
  tone: 'warning',
  title: '예약 결과를 확인하고 있어요',
  description: '다시 누르지 않아도 돼요.',
});

/**
 * 제출의 끝. 화면이 할 일을 고르는 데 쓴다.
 * @typedef {{ type: 'confirmed', reservationId: string }
 *   | { type: 'slot-sold-out' | 'popup-sold-out' | 'expired' | 'recheck' | 'failed' | 'login' }
 * } Outcome
 */

/** 결과를 모르는 실패. 서버가 처리했을 수 있다 (500, 502, 504, 시간 초과, 끊김. 503은 처리 전 거절) */
const isUncertain = (error) => {
  return isRetryable(error) || (error?.kind === 'http' && error.status === 500);
};

const confirmedOf = (response) => {
  const reservationId = response?.data?.reservationId;
  if (response?.code !== 'RESERVATION_CONFIRMED' || typeof reservationId !== 'string') return null;
  return { type: 'confirmed', reservationId };
};

/**
 * @param {import('vue').MaybeRefOrGetter<string>} popupId
 * @param {ReturnType<import('./useReserveFlow.js').useReserveFlow>} flow
 */
export const useReserveSubmit = (popupId, flow) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const entryStore = useEntryStore();

  /** 누른 뒤 끝날 때까지 (누르는 순간 켜진다) */
  const sending = ref(false);
  /** 지금 하는 일. busy: 503이라 같은 키로 다시 보내는 중, confirming: 결과를 확인하는 중 */
  const stage = ref('idle');
  /** 다시 보내지 않는 실패의 문구 (오류 띠) */
  const message = ref('');
  /** 고른 시간대가 방금 마감됐다 (SLOT_SOLD_OUT) */
  const justClosed = ref(false);

  /** 결과가 확정되지 않은 제출의 키와 시간대. 같은 시간대를 다시 내면 같은 키를 쓴다 */
  const pending = { submission: null, controller: null };
  if (getCurrentScope()) onScopeDispose(() => pending.controller?.abort());

  const failure = useFailureNotice(FAILURE_STAGE.AFTER_RESERVE);

  /** 요약 카드의 안내. 30초가 넘었거나 오프라인이면 FN-11 안내가 먼저다 */
  const notice = computed(() => {
    if (failure.notice.value) return failure.notice.value;
    if (stage.value === 'confirming') return CONFIRMING_NOTICE;
    if (stage.value === 'busy') return SERVER_BUSY_NOTICE;
    return null;
  });

  const send = (submission, signal) => reserve(
    toValue(popupId),
    { slotId: submission.slotId, idempotencyKey: submission.key },
    { signal },
  );

  /** 확정 예약이 있는지 API-06으로 확인한다. 흐름 조회라 실패하면 다시 조회한다 */
  const checkReserved = async (signal) => {
    const response = await retryUntilDone(() => getMyStatus(toValue(popupId), { signal }), {
      shouldRetry: (error) => isRetryableFor(API.MY_STATUS.type, error),
      signal,
      onRetry: failure.markFailed,
    });
    return confirmedOf(response);
  };

  /** 만료 응답. 확정 예약이 없음을 먼저 확인하고 안내한다 (03-api 4절) */
  const expiredOutcome = async (signal) => (await checkReserved(signal)) ?? { type: 'expired' };

  /**
   * 더 보내지 않는 실패를 화면이 할 일로 바꾼다. null이면 결과 확인을 이어간다.
   * @returns {Promise<Outcome|null>}
   */
  const settle = async (error, signal) => {
    if (error?.status === 401) return { type: 'login' };
    switch (error?.code) {
      case 'SLOT_SOLD_OUT':
        return { type: 'slot-sold-out' };
      case 'POPUP_SOLD_OUT':
        return { type: 'popup-sold-out' };
      case 'ENTRY_EXPIRED':
        return expiredOutcome(signal);
      case 'TIME_SLOT_NOT_FOUND':
      case 'IDEMPOTENCY_KEY_REUSED':
        return { type: 'failed' };
      default:
        // NOT_ENTERED, 없는 팝업, 표에 없는 4xx. 내 상태로 다시 확인한다 (04 12절)
        return { type: 'recheck' };
    }
  };

  /**
   * 결과 확인 루프 (04 4절). 바퀴마다 ① API-06 ② 같은 키·같은 slotId로 API-12.
   * REQUEST_IN_PROGRESS면 다음 한 바퀴는 ①만 한다. 횟수 제한이 없고 화면을 떠나면 멈춘다.
   * @returns {Promise<Outcome>}
   */
  const confirmLoop = async (submission, signal, { attempt = 0, skipResend = false } = {}) => {
    stage.value = 'confirming';
    failure.markFailed();
    await waitForRetry(retryDelayMs(attempt), signal);
    const next = (skip) => confirmLoop(submission, signal, {
      attempt: attempt + 1,
      skipResend: skip,
    });

    const status = await getMyStatus(toValue(popupId), { signal }).catch((error) => {
      if (signal.aborted) throw error;
      return error?.status === 401 ? { code: 'UNAUTHORIZED' } : null;
    });
    if (status?.code === 'UNAUTHORIZED') return { type: 'login' };
    const confirmed = confirmedOf(status);
    if (confirmed) return confirmed;
    if (skipResend) return next(false);

    try {
      const response = await send(submission, signal);
      return confirmedOf(response) ?? next(false);
    } catch (error) {
      if (signal.aborted) throw error;
      if (error?.code === 'REQUEST_IN_PROGRESS') return next(true);
      if (error?.code === 'ENTRY_NOT_STARTED') {
        await flow.ensureStarted();
        return next(false);
      }
      if (isUncertain(error)) return next(false);
      return settle(error, signal);
    }
  };

  /**
   * 한 번 제출한다. 503은 같은 키로 다시 보내고(자리가 줄지 않았음이 보장됨), 결과를 모르는 실패는
   * 결과 확인 루프로 간다.
   * @returns {Promise<Outcome>}
   */
  const submitOnce = async (submission, signal, attempt = 0) => {
    try {
      const response = await retryUntilDone(() => send(submission, signal), {
        shouldRetry: (error) => isRetryableFor(API.RESERVE.type, error),
        signal,
        onRetry: () => {
          stage.value = 'busy';
          failure.markFailed();
        },
      });
      // 성공 code가 예상과 다르면 data를 믿지 않고 결과를 확인한다 (04 12절)
      return confirmedOf(response) ?? confirmLoop(submission, signal);
    } catch (error) {
      if (signal.aborted) throw error;
      if (error?.code === 'REQUEST_IN_PROGRESS') {
        return confirmLoop(submission, signal, { skipResend: true });
      }
      if (error?.code === 'ENTRY_NOT_STARTED') {
        // 제한 시간을 시작한 뒤 같은 키로 다시 보낸다. 서버와 어긋나 반복되면 재시도 간격을 둔다
        await flow.ensureStarted();
        if (attempt > 0) await waitForRetry(retryDelayMs(attempt - 1), signal);
        return submitOnce(submission, signal, attempt + 1);
      }
      if (isUncertain(error)) return confirmLoop(submission, signal);
      return settle(error, signal);
    }
  };

  const unlock = () => {
    sending.value = false;
    flow.holding.value = false;
  };

  /**
   * 끝난 제출을 화면에 반영한다.
   * @param {Outcome} outcome
   */
  const apply = async (outcome) => {
    const id = toValue(popupId);
    if (outcome.type === 'confirmed') {
      // 상세로 돌아가면 바로 "이미 예약함"이 보이게 내 상태를 바꿔 둔다. 입장 토큰은 더 쓰지 않는다
      queryClient.setQueryData(['me', id], (old) => ({
        code: 'RESERVATION_CONFIRMED',
        data: { ...old?.data, popupId: id, reservationId: outcome.reservationId },
      }));
      entryStore.clear();
      router.replace({
        name: 'reservation-complete',
        params: { reservationId: outcome.reservationId },
      });
      return;
    }
    pending.submission = null;
    if (outcome.type === 'slot-sold-out') {
      justClosed.value = true;
      flow.refetchTimeSlots();
    } else if (outcome.type === 'popup-sold-out') {
      flow.markSoldOut();
    } else if (outcome.type === 'expired') {
      flow.markExpired();
    } else if (outcome.type === 'failed') {
      message.value = UNKNOWN_ERROR_MESSAGE;
      flow.refetchTimeSlots();
    } else if (outcome.type === 'recheck') {
      // 내 상태에 맞는 화면으로 보낸다. 예약 화면에 남는 상태면 문구를 남긴다
      unlock();
      const { data } = await flow.recheck();
      if (data?.code === 'ENTRY_GRANTED') message.value = UNKNOWN_ERROR_MESSAGE;
      return;
    }
    unlock();
  };

  /**
   * 예약을 보낸다. 누르는 순간 잠그고 첫 요청은 기다리지 않고 보낸다.
   * @param {string} slotId
   * @returns {Promise<Outcome['type']|null>} 끝난 종류. 화면을 떠나 멈췄으면 null
   */
  const submit = async (slotId) => {
    if (sending.value || !slotId) return null;
    sending.value = true;
    flow.holding.value = true;
    message.value = '';
    justClosed.value = false;
    stage.value = 'idle';
    if (pending.submission?.slotId !== slotId) {
      pending.submission = { key: crypto.randomUUID(), slotId };
    }
    const controller = new AbortController();
    pending.controller = controller;
    const { signal } = controller;

    try {
      const outcome = await submitOnce(pending.submission, signal);
      stage.value = 'idle';
      failure.markSucceeded();
      await apply(outcome);
      return outcome.type;
    } catch (error) {
      if (signal.aborted) return null;
      // 처리하지 못한 오류(화면 코드의 결함). 잠금을 풀고 안내를 남긴 뒤 오류 로그로 넘긴다 (F-8)
      stage.value = 'idle';
      failure.markSucceeded();
      message.value = UNKNOWN_ERROR_MESSAGE;
      unlock();
      throw error;
    } finally {
      if (pending.controller === controller) pending.controller = null;
    }
  };

  return {
    sending,
    notice,
    message,
    justClosed,
    submit,
  };
};
