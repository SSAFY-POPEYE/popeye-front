import {
  RETRY_JITTER_MAX,
  RETRY_JITTER_MIN,
  RETRY_MAX_MS,
  RETRY_STEPS_MS,
} from '@/shared/config.js';

// 재시도 규칙은 이 파일에만 둔다 (docs/04-resilience.md 1·3절).
// vue-query의 retry, retryDelay와 직접 돌리는 재시도 루프가 같은 함수를 쓴다.

/**
 * 요청의 종류. 실패했을 때 다시 보낼지는 종류로 정한다. endpoints.js가 API마다 하나를 붙인다.
 */
export const REQUEST_TYPE = Object.freeze({
  /** API-03, 04, 13, 14, 16, 17. 자동 재시도 없이 "불러오지 못했어요"와 다시 시도 버튼 */
  SCREEN_QUERY: 'screen-query',
  /** API-05, 06, 08, 11. 자동으로 다시 조회하고, 마지막으로 받은 값은 화면에 둔다 */
  FLOW_QUERY: 'flow-query',
  /** API-02, 07, 09, 10. 같은 요청을 다시 보내면 서버가 같은 결과를 준다 */
  SAME_RESULT_CHANGE: 'same-result-change',
  /** API-12, 15. 같은 Idempotency-Key로만 다시 보낸다. 시간 초과면 결과부터 확인한다 */
  KEYED_CHANGE: 'keyed-change',
  /** API-01. 503만 다시 보낸다. 시간 초과면 로그인으로 가입 여부를 확인한다 */
  SIGNUP: 'signup',
  /** API-18. 다시 보내지 않는다 */
  CLIENT_LOG: 'client-log',
});

const RETRY_STATUSES = [502, 503, 504];

const isStatus = (error, status) => error?.kind === 'http' && error.status === status;

/**
 * 다시 보내도 되는 실패인가. 502·503·504·시간 초과·네트워크 끊김만 해당한다.
 * 4xx와 500은 해당하지 않는다 (500은 isRetryableFor에서 요청 종류별로 정한다).
 * @param {import('./http.js').ApiError} error
 * @returns {boolean}
 */
export const isRetryable = (error) => {
  if (error?.kind === 'timeout' || error?.kind === 'network') return true;
  return error?.kind === 'http' && RETRY_STATUSES.includes(error.status);
};

// 요청 종류별 자동 재시도 표 (docs/04-resilience.md 1절)
const RETRY_RULES = {
  [REQUEST_TYPE.SCREEN_QUERY]: () => false,
  // 500은 명세에 자동 재시도 여부가 없다. 502처럼 다시 보낸다 (제안. 06-open-questions C-4)
  [REQUEST_TYPE.FLOW_QUERY]: (error) => isRetryable(error) || isStatus(error, 500),
  [REQUEST_TYPE.SAME_RESULT_CHANGE]: (error) => isRetryable(error) || isStatus(error, 500),
  // 503은 처리 전에 거절했다는 뜻이라 같은 키로 다시 보낸다. 나머지는 결과부터 확인한다
  [REQUEST_TYPE.KEYED_CHANGE]: (error) => isStatus(error, 503),
  // 503만 다시 보낸다 (제안). 시간 초과는 다시 보내지 않는다 (명세)
  [REQUEST_TYPE.SIGNUP]: (error) => isStatus(error, 503),
  [REQUEST_TYPE.CLIENT_LOG]: () => false,
};

/**
 * 이 종류의 요청이 이 실패를 자동으로 다시 보내는가. 모르는 종류는 보내지 않는다.
 * @param {string} requestType REQUEST_TYPE의 값
 * @param {import('./http.js').ApiError} error
 * @returns {boolean}
 */
export const isRetryableFor = (requestType, error) => {
  const rule = RETRY_RULES[requestType];
  return rule ? rule(error) : false;
};

/**
 * vue-query 조회의 retry 기본값. 흐름 조회만 다시 보내고 화면 조회는 보내지 않는다.
 * 횟수 제한은 두지 않는다. 화면을 떠나면 vue-query가 멈춘다.
 * @param {number} failureCount
 * @param {unknown} error
 * @returns {boolean}
 */
export const shouldRetryQuery = (failureCount, error) => {
  if (error?.requestType !== REQUEST_TYPE.FLOW_QUERY) return false;
  return isRetryableFor(REQUEST_TYPE.FLOW_QUERY, error);
};

/**
 * 사람마다 간격을 조금씩 다르게 하는 배수.
 * @param {() => number} [random]
 * @returns {number} RETRY_JITTER_MIN 이상 RETRY_JITTER_MAX 미만
 */
export const jitter = (random = Math.random) => {
  return RETRY_JITTER_MIN + random() * (RETRY_JITTER_MAX - RETRY_JITTER_MIN);
};

/**
 * 몇 번째 재시도 전에 기다릴 시간. attempt는 0부터 센다. 1, 2, 4, 8초 뒤, 그다음 10초마다.
 * 서버가 Retry-After를 주면 그 값을 그대로 쓴다. 첫 요청에는 쓰지 않는다.
 * @param {number} attempt
 * @param {{ retryAfterMs?: number|null }} [error]
 * @param {() => number} [random]
 * @returns {number} 밀리초
 */
export const retryDelayMs = (attempt, error, random = Math.random) => {
  if (typeof error?.retryAfterMs === 'number') return error.retryAfterMs;
  const base = RETRY_STEPS_MS[attempt] ?? RETRY_MAX_MS;
  return Math.round(base * jitter(random));
};

/**
 * ms만큼 기다린다. 연결이 돌아오면(online) 바로 끝낸다. signal이 오면 그 이유로 실패한다.
 * @param {number} ms
 * @param {AbortSignal} [signal]
 * @param {EventTarget} [events] online 이벤트를 받을 곳
 * @returns {Promise<void>}
 */
export const waitForRetry = (ms, signal, events = globalThis) => {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const handlers = {};
    const cleanup = () => {
      clearTimeout(handlers.timer);
      events.removeEventListener?.('online', handlers.done);
      signal?.removeEventListener('abort', handlers.abort);
    };
    handlers.done = () => {
      cleanup();
      resolve();
    };
    handlers.abort = () => {
      cleanup();
      reject(signal.reason);
    };
    handlers.timer = setTimeout(handlers.done, ms);
    events.addEventListener?.('online', handlers.done);
    signal?.addEventListener('abort', handlers.abort);
  });
};

/**
 * task가 성공할 때까지 부른다. 첫 시도는 기다리지 않고 바로 한다 (CLAUDE.md 규칙 1).
 * 횟수 제한이 없다. 사용자가 화면을 떠나거나 작업을 멈추면 signal로 멈춘다.
 * 한 작업에 루프를 하나만 돌린다. 같은 작업의 재시도를 동시에 여러 개 보내지 않는다.
 * @template T
 * @param {(attempt: number) => Promise<T>} task attempt는 0부터
 * @param {Object} options
 * @param {(error: unknown) => boolean} options.shouldRetry 다시 보낼 실패인가
 * @param {AbortSignal} [options.signal]
 * @param {(error: unknown, attempt: number) => void} [options.onRetry] 기다리기 전에 부른다
 * @param {EventTarget} [options.events] online 이벤트를 받을 곳. 테스트에서 바꾼다
 * @returns {Promise<T>}
 */
export const retryUntilDone = (task, {
  shouldRetry,
  signal,
  onRetry,
  events = globalThis,
}) => {
  const run = async (attempt) => {
    try {
      return await task(attempt);
    } catch (error) {
      if (signal?.aborted || !shouldRetry(error)) throw error;
      onRetry?.(error, attempt);
      await waitForRetry(retryDelayMs(attempt, error), signal, events);
      return run(attempt + 1);
    }
  };
  return run(0);
};
