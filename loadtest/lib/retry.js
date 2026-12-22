// 프론트의 재시도 규칙을 k6에서 쓸 수 있게 옮긴 것 (docs/04-resilience.md 1·3절).
// 원본은 src/shared/api/retryPolicy.js다. 원본은 '@/' 경로를 써서 k6가 읽지 못한다.
// 원본의 규칙을 바꾸면 여기도 같이 바꾼다. 숫자는 계획 파일(plan.json)의 front에서 받는다.

/** 요청의 종류. 실패했을 때 다시 보낼지는 종류로 정한다 */
export const REQUEST_TYPE = Object.freeze({
  /** API-06, 08, 11 */
  FLOW_QUERY: 'flow-query',
  /** API-07, 09, 10 */
  SAME_RESULT_CHANGE: 'same-result-change',
  /** API-12 */
  KEYED_CHANGE: 'keyed-change',
  /** API-13 */
  SCREEN_QUERY: 'screen-query',
});

const RETRY_STATUSES = [502, 503, 504];

/**
 * 502·503·504·시간 초과·네트워크 끊김인가.
 * @param {import('./api.js').ApiResult} result
 */
export const isRetryable = (result) => {
  return result.kind !== 'http' || RETRY_STATUSES.includes(result.status);
};

const RETRY_RULES = {
  [REQUEST_TYPE.FLOW_QUERY]: (result) => isRetryable(result) || result.status === 500,
  [REQUEST_TYPE.SAME_RESULT_CHANGE]: (result) => isRetryable(result) || result.status === 500,
  [REQUEST_TYPE.KEYED_CHANGE]: (result) => result.status === 503,
  [REQUEST_TYPE.SCREEN_QUERY]: () => false,
};

/**
 * 이 종류의 요청이 이 실패를 자동으로 다시 보내는가.
 * @param {string} requestType
 * @param {import('./api.js').ApiResult} result
 */
export const isRetryableFor = (requestType, result) => RETRY_RULES[requestType](result);

/**
 * 예약(API-12)의 결과를 알 수 없는 실패인가. 새 키로 다시 보내지 않고 결과부터 확인한다.
 * @param {import('./api.js').ApiResult} result
 */
export const isUncertain = (result) => isRetryable(result) || result.status === 500;

/**
 * 몇 번째 재시도 전에 기다릴 시간. attempt는 0부터. 1, 2, 4, 8초, 그다음 10초마다 (0.8~1.2배).
 * 서버가 Retry-After를 주면 그 값을 그대로 쓴다.
 * @param {number} attempt
 * @param {import('./api.js').ApiResult|null} result
 * @param {{ retryStepsMs: number[], retryMaxMs: number, jitterMin: number, jitterMax: number }} front
 * @returns {number} 밀리초
 */
export const retryDelayMs = (attempt, result, front) => {
  if (typeof result?.retryAfterMs === 'number') return result.retryAfterMs;
  const base = front.retryStepsMs[attempt] ?? front.retryMaxMs;
  return Math.round(base * (front.jitterMin + Math.random() * (front.jitterMax - front.jitterMin)));
};
