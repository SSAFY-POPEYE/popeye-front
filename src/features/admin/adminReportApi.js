import { request } from '@/shared/api/http.js';
import { REQUEST_TYPE } from '@/shared/api/retryPolicy.js';

// 관리자 리포트의 API (docs/06-open-questions.md C-2). 화면은 이 함수와 아래 모양만 안다.
// 12-16에 프론트가 임시로 정한 계약이고, 12-22에 백엔드 main의 API-19~22와 같음을 실제 호출로 확인했다.
// ID는 임시 계약의 것을 그대로 쓴다. ADMIN-01 = API-19(목록), ADMIN-02 = API-20(만들기),
// ADMIN-03 = API-21(상세), ADMIN-04 = API-22(AI 해석 다시 받기).

// ---------------------------------------------------------------------------
// 응답 모양

/**
 * @typedef {'ANALYZING'|'COMPLETED'|'FAILED'} AiStatus
 * ANALYZING: AI가 해석하는 중 (서버가 뒤에서 함). FAILED: 시간 초과, 오류, 형식 틀림
 */

/**
 * @typedef {Object} ReportSummary ADMIN-01의 items
 * @property {string} reportId
 * @property {string} memo 예: "LT-01 3차"
 * @property {string} from 구간 시작 (+09:00이 붙은 시각)
 * @property {string} to 구간 끝
 * @property {string} createdAt
 * @property {AiStatus} aiStatus
 */

/**
 * 집계한 숫자 한 줄. 한 줄의 시간 폭은 서버가 정한다. 값이 없으면 null.
 * 키는 docs/02-screens.md FN-15 "표에 넣는 값"의 4묶음이다 (adminReportFormat.js의 METRIC_GROUPS).
 * @typedef {Object} MetricRow
 * @property {string} from
 * @property {string} to
 * @property {Record<string, number|null>} values
 */

/**
 * AI의 답 (02-screens FN-15 "AI의 답 형식"). 화면에는 텍스트로만 넣는다 (CLAUDE.md 규칙 13).
 * @typedef {Object} AiAnalysis
 * @property {string} summary
 * @property {{ from: string, to: string, situation: string }[]} phases
 * @property {{ where: string, evidence: string[] }} bottleneck
 * @property {string[]} nextActions
 */

/**
 * @typedef {Object} ReportDetail ADMIN-03
 * @property {string} reportId
 * @property {string} memo
 * @property {string} from
 * @property {string} to
 * @property {string} createdAt
 * @property {AiStatus} aiStatus
 * @property {{ rows: MetricRow[] }} metrics 서버가 집계한 값. AI가 틀려도 표는 맞다
 * @property {AiAnalysis|null} ai COMPLETED일 때만 있다
 * @property {boolean} evidenceMismatch AI가 근거로 든 숫자가 표에 없음 (서버가 판정)
 */

/**
 * @typedef {Object} ReportCreateBody ADMIN-02
 * @property {string} from +09:00이 붙은 시각
 * @property {string} to
 * @property {string} memo
 */

/**
 * @typedef {Object} ReportAiState ADMIN-02, ADMIN-04의 data
 * @property {string} reportId
 * @property {AiStatus} aiStatus
 */

// ---------------------------------------------------------------------------
// API ID와 요청 종류 (docs/04-resilience.md 1절의 표를 따른다)

export const ADMIN_API = Object.freeze({
  REPORT_LIST: { id: 'ADMIN-01', type: REQUEST_TYPE.SCREEN_QUERY },
  REPORT_CREATE: { id: 'ADMIN-02', type: REQUEST_TYPE.KEYED_CHANGE },
  REPORT_DETAIL: { id: 'ADMIN-03', type: REQUEST_TYPE.SCREEN_QUERY },
  REPORT_AI_ANALYSIS: { id: 'ADMIN-04', type: REQUEST_TYPE.SAME_RESULT_CHANGE },
});

/** 관리자 API가 관리자가 아닌 회원에게 주는 code. 화면은 "찾을 수 없는 페이지예요"를 그린다 */
export const FORBIDDEN_CODE = 'FORBIDDEN';

const call = (api, options) => request({ apiId: api.id, requestType: api.type, ...options });
const segment = (value) => encodeURIComponent(value);

/**
 * ADMIN-01 리포트 목록. 성공 200 ADMIN_REPORT_LIST, data Page (items: ReportSummary[])
 * @param {{ page?: number, size?: number }} [params]
 * @param {{ signal?: AbortSignal }} [options]
 */
export const getReports = ({ page = 0, size } = {}, { signal } = {}) => call(
  ADMIN_API.REPORT_LIST,
  {
    path: '/admin/reports',
    query: size === undefined ? { page } : { page, size },
    auth: true,
    signal,
  },
);

/**
 * ADMIN-02 리포트 만들기. 숫자 집계는 이 요청 안에서 끝나고, AI 해석은 서버가 뒤에서 한다.
 * 성공 201 ADMIN_REPORT_CREATED, data ReportAiState (aiStatus: ANALYZING).
 * 실패: 400 VALIDATION_FAILED, 422 REPORT_NO_METRICS, 502 METRICS_UNAVAILABLE, 403 FORBIDDEN.
 * 키는 만들기 버튼을 누를 때 만들어 넘긴다. 입력을 고치기 전까지 같은 키.
 * @param {ReportCreateBody} body
 * @param {{ idempotencyKey: string }} params
 * @param {{ signal?: AbortSignal }} [options]
 */
export const createReport = (body, { idempotencyKey }, { signal } = {}) => call(
  ADMIN_API.REPORT_CREATE,
  {
    method: 'POST',
    path: '/admin/reports',
    body,
    auth: true,
    idempotencyKey,
    signal,
  },
);

/**
 * ADMIN-03 리포트 상세. 다시 열어도 AI를 부르지 않는다.
 * 성공 200 ADMIN_REPORT_DETAIL, data ReportDetail. 실패: 404 REPORT_NOT_FOUND, 403 FORBIDDEN
 * @param {string} reportId
 * @param {{ signal?: AbortSignal }} [options]
 */
export const getReport = (reportId, { signal } = {}) => call(ADMIN_API.REPORT_DETAIL, {
  path: `/admin/reports/${segment(reportId)}`,
  auth: true,
  signal,
});

/**
 * ADMIN-04 AI 해석 다시 받기. 이미 해석하는 중이면 같은 응답을 준다.
 * 성공 202 ADMIN_REPORT_AI_STARTED, data ReportAiState (aiStatus: ANALYZING)
 * @param {string} reportId
 * @param {{ signal?: AbortSignal }} [options]
 */
export const requestAiAnalysis = (reportId, { signal } = {}) => call(
  ADMIN_API.REPORT_AI_ANALYSIS,
  {
    method: 'POST',
    path: `/admin/reports/${segment(reportId)}/ai-analysis`,
    auth: true,
    signal,
  },
);
