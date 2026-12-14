import { HttpResponse, delay, http } from 'msw';
import { BUSY_HTML, errorBody } from './fixtures/responses.js';
import { API_BASE, replyServerTime } from './handlers.js';

// 실패를 일부러 만드는 시나리오 (docs/04-resilience.md 14절, 06-open-questions D-7).
// 주소에 ?mock=이름을 붙여 고른다. 고른 시나리오는 탭을 닫을 때까지 유지되고, ?mock=off로 끈다.
// 시나리오 핸들러는 기본 핸들러보다 먼저 답한다. 실제 서버로 옮긴 API에도 답한다.
// 기능별 시나리오(API-07이 503을 세 번 준 뒤 성공 등)는 그 기능 단계에서 추가한다.

const STORAGE_KEY = 'popeye.mock';
const EVERY_API = `${API_BASE}/*`;
const SIGNUP_URL = `${API_BASE}/auth/signup`;
const LOGIN_URL = `${API_BASE}/auth/login`;

const busyHtml = () => new HttpResponse(BUSY_HTML, {
  status: 503,
  headers: { 'Content-Type': 'text/html' },
});

/**
 * 처음 times번은 fail로 답하고, 그 뒤로는 답하지 않는다 (다음 핸들러가 답한다).
 * 횟수는 페이지를 새로 열 때까지 유지된다.
 * @param {number} times
 * @param {() => Response | Promise<Response>} fail
 */
const failTimes = (times, fail) => {
  const state = { count: 0 };
  return () => {
    if (state.count >= times) return undefined;
    state.count += 1;
    return fail();
  };
};

/**
 * @typedef {Object} Scenario
 * @property {string} description
 * @property {import('msw').RequestHandler[]} handlers
 * @property {number} [serverOffsetMs] 가짜 서버 시계를 기기보다 이만큼 앞당긴다
 */

/** @type {Record<string, Scenario>} */
export const SCENARIOS = {
  busy: {
    description: '모든 API가 503 (HTML 본문, Retry-After 없음)',
    handlers: [http.all(EVERY_API, busyHtml)],
  },
  timeout: {
    description: '모든 API가 응답하지 않음 (요청 시간 제한에 걸림)',
    handlers: [
      http.all(EVERY_API, async () => {
        await delay('infinite');
      }),
    ],
  },
  'network-down': {
    description: '모든 API가 전송 단계에서 실패',
    handlers: [http.all(EVERY_API, () => HttpResponse.error())],
  },
  'server-time-ahead': {
    description: '서버 시각이 기기보다 3분 빠름',
    handlers: [http.get(`${API_BASE}/server-time`, replyServerTime)],
    serverOffsetMs: 3 * 60 * 1000,
  },

  // 회원 (2단계)
  'login-failed': {
    description: '로그인(API-02)이 401 LOGIN_FAILED',
    handlers: [
      http.post(LOGIN_URL, () => HttpResponse.json(
        errorBody('LOGIN_FAILED', { message: '이메일 또는 비밀번호가 맞지 않아요.' }),
        { status: 401 },
      )),
    ],
  },
  'login-busy': {
    description: '로그인(API-02)이 503(HTML)을 세 번 준 뒤 성공',
    handlers: [http.post(LOGIN_URL, failTimes(3, busyHtml))],
  },
  'signup-invalid': {
    description: '회원가입(API-01)이 400 VALIDATION_FAILED (이메일, 전화번호)',
    handlers: [
      http.post(SIGNUP_URL, () => HttpResponse.json(
        errorBody('VALIDATION_FAILED', {
          message: '입력한 내용을 확인해 주세요.',
          fieldErrors: [
            { field: 'email', reason: '이메일 형식이 아니에요.' },
            { field: 'phone', reason: '숫자 10~11자리여야 해요.' },
          ],
        }),
        { status: 400 },
      )),
    ],
  },
  'email-duplicated': {
    description: '회원가입(API-01)이 409 EMAIL_DUPLICATED',
    handlers: [
      http.post(SIGNUP_URL, () => HttpResponse.json(
        errorBody('EMAIL_DUPLICATED', { message: '이미 가입된 이메일이에요.' }),
        { status: 409 },
      )),
    ],
  },
  'signup-uncertain': {
    description: '회원가입(API-01) 첫 요청은 응답 없음(시간 초과), 그다음은 409 EMAIL_DUPLICATED',
    handlers: [
      http.post(SIGNUP_URL, failTimes(1, async () => {
        await delay('infinite');
      })),
      http.post(SIGNUP_URL, () => HttpResponse.json(
        errorBody('EMAIL_DUPLICATED', { message: '이미 가입된 이메일이에요.' }),
        { status: 409 },
      )),
    ],
  },
  unauthorized: {
    description: 'Authorization이 붙은 요청은 모두 401 UNAUTHORIZED (로그인 만료)',
    handlers: [
      http.all(EVERY_API, ({ request }) => {
        if (!request.headers.has('Authorization')) return undefined;
        return HttpResponse.json(
          errorBody('UNAUTHORIZED', { message: '다시 로그인해 주세요.' }),
          { status: 401 },
        );
      }),
    ],
  },
};

/**
 * 주소의 ?mock=이름을 읽어 고른 시나리오를 돌려준다. 없으면 null.
 * @param {string} [search]
 * @returns {(Scenario & { name: string }) | null}
 */
export const selectScenario = (search = window.location.search) => {
  const requested = new URLSearchParams(search).get('mock');
  if (requested === 'off') sessionStorage.removeItem(STORAGE_KEY);
  if (requested && requested !== 'off') sessionStorage.setItem(STORAGE_KEY, requested);

  const name = sessionStorage.getItem(STORAGE_KEY);
  if (!name) return null;
  if (!SCENARIOS[name]) {
    console.warn(`[MSW] 없는 시나리오: ${name}. 고를 수 있는 것: ${Object.keys(SCENARIOS).join(', ')}`);
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }
  return { name, ...SCENARIOS[name] };
};
