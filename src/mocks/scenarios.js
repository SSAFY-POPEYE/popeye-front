import { HttpResponse, delay, http } from 'msw';
import { BUSY_HTML } from './fixtures/responses.js';
import { API_BASE, replyServerTime } from './handlers.js';

// 실패를 일부러 만드는 시나리오 (docs/04-resilience.md 14절, 06-open-questions D-7).
// 주소에 ?mock=이름을 붙여 고른다. 고른 시나리오는 탭을 닫을 때까지 유지되고, ?mock=off로 끈다.
// 시나리오 핸들러는 기본 핸들러보다 먼저 답한다. 실제 서버로 옮긴 API에도 답한다.
// 기능별 시나리오(API-07이 503을 세 번 준 뒤 성공 등)는 그 기능 단계에서 추가한다.

const STORAGE_KEY = 'popeye.mock';
const EVERY_API = `${API_BASE}/*`;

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
    handlers: [
      http.all(EVERY_API, () => new HttpResponse(BUSY_HTML, {
        status: 503,
        headers: { 'Content-Type': 'text/html' },
      })),
    ],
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
};

/**
 * 주소의 ?mock=이름을 읽어 고른 시나리오를 돌려준다. 없으면 null.
 * @param {string} [search]
 * @returns {(Scenario & { name: string }) | null}
 */
export function selectScenario(search = window.location.search) {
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
}
