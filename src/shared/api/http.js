import { REQUEST_TIMEOUT_MS } from '@/shared/config.js';
import { serverClock } from '@/shared/time/serverClock.js';

// fetch를 감싼 얇은 함수 (docs/04-resilience.md 2절). 화면 코드는 fetch를 직접 부르지 않는다.
// 헤더는 이 파일 한 곳에서만 붙인다 (06-open-questions A-2, A-3).

/**
 * 실패하면 던지는 에러.
 * kind는 응답을 받았는지(http), 시간 초과인지(timeout), 전송 자체가 실패했는지(network)다.
 */
export class ApiError extends Error {
  /**
   * @param {Object} fields
   * @param {'http'|'timeout'|'network'} fields.kind
   * @param {number|null} [fields.status] HTTP 상태. 응답이 없으면 null
   * @param {string|null} [fields.code] 서버의 code. 본문이 JSON이 아니면 null
   * @param {string|null} [fields.message] 서버의 message. 화면 분기에 쓰지 않는다
   * @param {{ field: string, reason: string }[]} [fields.fieldErrors]
   * @param {number|null} [fields.retryAfterMs] Retry-After 헤더를 해석한 값
   * @param {string|null} [fields.apiId] 'API-07' 같은 ID
   * @param {string|null} [fields.requestType] retryPolicy.js의 REQUEST_TYPE 값
   */
  constructor({
    kind,
    status = null,
    code = null,
    message = null,
    fieldErrors = [],
    retryAfterMs = null,
    apiId = null,
    requestType = null,
  }) {
    super(message ?? '');
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.code = code;
    this.message = message;
    this.fieldErrors = fieldErrors;
    this.retryAfterMs = retryAfterMs;
    this.apiId = apiId;
    this.requestType = requestType;
  }
}

const settings = {
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? '/api',
  /** @type {() => string|null} */
  getAccessToken: () => null,
  /** @type {() => string|null} */
  getEntryToken: () => null,
  /** @type {(error: ApiError) => void} */
  onUnauthorized: () => {},
};

/**
 * 토큰을 꺼내는 함수와 로그인 만료 처리를 꽂는다. 앱을 시작할 때 한 번 부른다 (app/authGuard.js).
 * @param {{
 *   getAccessToken?: () => string|null,
 *   getEntryToken?: () => string|null,
 *   onUnauthorized?: (error: ApiError) => void,
 * }} options
 */
export const configureHttp = (options) => {
  Object.assign(settings, options);
};

/**
 * Retry-After 헤더를 밀리초로 바꾼다. 초 단위 숫자와 HTTP 날짜를 모두 받는다.
 * 날짜는 서버 시각 기준으로 남은 시간을 계산한다.
 * @param {string|null} value
 * @param {number} [nowMs]
 * @returns {number|null}
 */
export const parseRetryAfter = (value, nowMs = serverClock.now()) => {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  // HTTP 날짜는 GMT로 끝난다 (예: Sun, 20 Dec 2026 05:00:10 GMT).
  // Date.parse는 '1.5' 같은 값도 날짜로 읽으므로 모양을 먼저 확인한다.
  if (!/ GMT$/.test(trimmed)) return null;
  const dateMs = Date.parse(trimmed);
  if (Number.isNaN(dateMs)) return null;
  return Math.max(0, dateMs - nowMs);
};

// 502·503·504는 본문이 HTML이거나 비어 있을 수 있다. 해석에 실패해도 던지지 않는다.
const parseJson = (text) => {
  if (!text) return null;
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
};

const stringOrNull = (value) => (typeof value === 'string' ? value : null);

const buildHeaders = ({
  body,
  auth,
  entryToken,
  idempotencyKey,
}) => {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = settings.getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  if (entryToken) {
    const token = settings.getEntryToken();
    if (token) headers['X-Entry-Token'] = token;
  }
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  return headers;
};

const buildUrl = (path, query) => {
  const search = query ? new URLSearchParams(query).toString() : '';
  return `${settings.baseUrl}${path}${search ? `?${search}` : ''}`;
};

/**
 * @typedef {Object} RequestOptions
 * @property {string} apiId 'API-07' 같은 ID. 에러에 실린다
 * @property {string} requestType retryPolicy.js의 REQUEST_TYPE 값. 에러에 실린다
 * @property {'GET'|'POST'} [method]
 * @property {string} path 기본 경로 뒤의 경로. 예: '/popups/501'
 * @property {Record<string, string|number>} [query]
 * @property {unknown} [body] JSON으로 보낼 본문
 * @property {boolean} [auth] Authorization을 붙인다
 * @property {boolean} [entryToken] X-Entry-Token을 붙인다
 * @property {string} [idempotencyKey] Idempotency-Key. 받은 값을 그대로 싣는다
 * @property {boolean} [anonymous] 헤더와 쿠키를 하나도 싣지 않는다 (API-08, CLAUDE.md 규칙 8)
 * @property {boolean} [keepalive] 화면을 떠나도 보낸다 (API-18)
 * @property {AbortSignal} [signal] 사용자가 멈추거나 화면을 떠나면 abort
 * @property {number} [timeoutMs]
 */

/**
 * @typedef {Object} ApiResponse
 * @property {number} status 201과 200을 구분할 수 있게 남긴다
 * @property {string|null} code
 * @property {*} data
 */

/**
 * 요청을 한 번 보낸다. 재시도하지 않는다 (재시도는 retryPolicy.js).
 * 성공(2xx)이면 { status, code, data }를 돌려주고, 실패면 ApiError를 던진다.
 * signal로 멈추면 ApiError가 아니라 signal의 이유(AbortError)를 그대로 던진다.
 * @param {RequestOptions} options
 * @returns {Promise<ApiResponse>}
 */
export const request = async ({
  apiId,
  requestType,
  method = 'GET',
  path,
  query,
  body,
  auth = false,
  entryToken = false,
  idempotencyKey,
  anonymous = false,
  keepalive = false,
  signal,
  timeoutMs = REQUEST_TIMEOUT_MS,
}) => {
  const failure = { apiId, requestType };
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  const init = {
    method,
    signal: signal ? AbortSignal.any([signal, timeout.signal]) : timeout.signal,
    keepalive,
  };
  if (anonymous) {
    init.credentials = 'omit';
  } else {
    const headers = buildHeaders({
      body,
      auth,
      entryToken,
      idempotencyKey,
    });
    if (Object.keys(headers).length > 0) init.headers = headers;
  }
  if (body !== undefined) init.body = JSON.stringify(body);

  const sentAt = performance.now();
  const received = await fetch(buildUrl(path, query), init)
    .then(async (response) => ({ response, text: await response.text() }))
    .catch((error) => {
      if (signal?.aborted) throw signal.reason;
      if (timeout.signal.aborted) throw new ApiError({ kind: 'timeout', ...failure });
      throw new ApiError({ kind: 'network', message: error?.message ?? null, ...failure });
    })
    .finally(() => clearTimeout(timer));
  const receivedAt = performance.now();
  const { response, text } = received;
  const json = parseJson(text);

  if (!response.ok) {
    const error = new ApiError({
      kind: 'http',
      status: response.status,
      code: stringOrNull(json?.code),
      message: stringOrNull(json?.message),
      fieldErrors: Array.isArray(json?.fieldErrors) ? json.fieldErrors : [],
      retryAfterMs: parseRetryAfter(response.headers.get('Retry-After')),
      ...failure,
    });
    // 로그인이 필요한 API의 401은 로그인 만료다. 화면마다 처리하지 않고 여기 한 곳에서 알린다.
    // 로그인(API-02)은 auth가 없어서 401 LOGIN_FAILED는 이 흐름을 타지 않는다 (04 9절)
    if (auth && response.status === 401) settings.onUnauthorized(error);
    throw error;
  }

  const data = json?.data ?? null;
  // 응답에 서버 시각이 실려 오면 서버 시계를 다시 맞춘다 (04 2절 제안)
  if (typeof data?.serverTime === 'string') {
    serverClock.observe(data.serverTime, sentAt, receivedAt);
  }
  return { status: response.status, code: stringOrNull(json?.code), data };
};
