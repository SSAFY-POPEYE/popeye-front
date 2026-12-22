import http from 'k6/http';
import { Counter, Rate, Trend } from 'k6/metrics';

// 시나리오가 부르는 API-06~13. 경로와 헤더는 src/shared/api/endpoints.js, http.js와 같다.

/** k6가 시간 초과에 붙이는 error_code */
const TIMEOUT_ERROR_CODE = 1050;

/** 서버가 답한 요청의 비율. 5xx, 시간 초과, 끊김이 실패다. 자동 중단 기준에 쓴다 */
const answered = new Rate('lt_answered');
const failedByStatus = new Counter('lt_fail_5xx');
const failedByTimeout = new Counter('lt_fail_timeout');
const failedByNetwork = new Counter('lt_fail_network');

/** API별 걸린 시간. 요청 직전부터 본문을 다 받을 때까지 */
const durations = {
  'API-06': new Trend('lt_ms_api06', true),
  'API-07': new Trend('lt_ms_api07', true),
  'API-08': new Trend('lt_ms_api08', true),
  'API-09': new Trend('lt_ms_api09', true),
  'API-10': new Trend('lt_ms_api10', true),
  'API-11': new Trend('lt_ms_api11', true),
  'API-12': new Trend('lt_ms_api12', true),
  'API-13': new Trend('lt_ms_api13', true),
};

/**
 * @typedef {Object} ApiResult
 * @property {'http'|'timeout'|'network'} kind
 * @property {number} status 응답이 없으면 0
 * @property {boolean} ok 2xx
 * @property {string|null} code
 * @property {*} data
 * @property {number|null} retryAfterMs
 * @property {number} ms 걸린 시간
 * @property {number} errorCode k6의 error_code. 없으면 0
 */

const parseBody = (response) => {
  try {
    const body = JSON.parse(response.body);
    return body !== null && typeof body === 'object' ? body : null;
  } catch {
    // 502·503·504는 본문이 HTML이거나 비어 있을 수 있다
    return null;
  }
};

const kindOf = (response) => {
  if (response.status !== 0) return 'http';
  return response.error_code === TIMEOUT_ERROR_CODE ? 'timeout' : 'network';
};

const parseRetryAfter = (value) => (/^\d+$/.test(value ?? '') ? Number(value) * 1000 : null);

const count = (result) => {
  const isAnswered = result.kind === 'http' && result.status < 500;
  answered.add(isAnswered);
  if (isAnswered) return;
  if (result.kind === 'timeout') failedByTimeout.add(1);
  else if (result.kind === 'network') failedByNetwork.add(1);
  else failedByStatus.add(1);
};

/**
 * 회원 한 명이 쓰는 API 함수. entryToken은 입장한 뒤에 넘긴다.
 * @param {{ target: string, popupId: string, front: { timeoutMs: number } }} plan
 * @param {{ accessToken: string }} account
 */
export const createApi = (plan, account) => {
  const popupUrl = `${plan.target}/api/popups/${plan.popupId}`;

  const send = (apiId, method, url, { body = null, headers = {} } = {}) => {
    const startedMs = Date.now();
    const response = http.request(method, url, body, {
      headers,
      timeout: plan.front.timeoutMs,
      redirects: 0,
      tags: { name: apiId },
    });
    const ms = Date.now() - startedMs;
    const payload = parseBody(response);
    const result = {
      kind: kindOf(response),
      status: response.status,
      ok: response.status >= 200 && response.status < 300,
      code: typeof payload?.code === 'string' ? payload.code : null,
      data: payload?.data ?? null,
      retryAfterMs: parseRetryAfter(response.headers['Retry-After']),
      ms,
      errorCode: response.error_code,
    };
    durations[apiId].add(ms);
    count(result);
    return result;
  };

  const auth = { Authorization: `Bearer ${account.accessToken}` };
  const json = { ...auth, 'Content-Type': 'application/json' };
  const withEntry = (headers, entryToken) => ({ ...headers, 'X-Entry-Token': entryToken });

  return {
    /** API-06 내 상태 */
    myStatus: () => send('API-06', 'GET', `${popupUrl}/me`, { headers: auth }),

    /** API-07 번호표 발급 */
    issueTicket: () => send('API-07', 'POST', `${popupUrl}/queue/tickets`, {
      body: '{}',
      headers: json,
    }),

    /** API-08 현재 입장 번호. 누구에게나 같은 요청이라 헤더를 붙이지 않는다 (CLAUDE.md 규칙 8) */
    queueStatus: () => send('API-08', 'GET', `${popupUrl}/queue/status`),

    /** API-09 입장 */
    enter: (ticketId) => send('API-09', 'POST', `${popupUrl}/entry`, {
      body: JSON.stringify({ ticketId }),
      headers: json,
    }),

    /** API-10 예약 제한 시간 시작. 본문 없음 */
    startEntry: (entryToken) => send('API-10', 'POST', `${popupUrl}/entry/start`, {
      headers: withEntry(auth, entryToken),
    }),

    /** API-11 시간대와 남은 자리 */
    timeSlots: (entryToken) => send('API-11', 'GET', `${popupUrl}/time-slots`, {
      headers: withEntry(auth, entryToken),
    }),

    /** API-12 예약. 같은 제출의 재시도는 같은 키와 같은 slotId */
    reserve: (entryToken, { slotId, key }) => send('API-12', 'POST', `${popupUrl}/reservations`, {
      body: JSON.stringify({ slotId }),
      headers: { ...withEntry(json, entryToken), 'Idempotency-Key': key },
    }),

    /** API-13 예약 상세 */
    reservation: (reservationId) => send(
      'API-13',
      'GET',
      `${plan.target}/api/reservations/${reservationId}`,
      { headers: auth },
    ),
  };
};
