import { formatVisit } from '@/shared/time/kst.js';

// 관리자 리포트 화면의 표시 (docs/02-screens.md FN-15). 문구는 시안이 없어 같은 말투로 새로 썼다.

/**
 * 집계한 숫자 표의 칸. 묶음과 값은 02-screens FN-15 "표에 넣는 값" 그대로다.
 * key는 임시 계약(ADMIN-03)의 metrics.rows[].values 키다.
 */
export const METRIC_GROUPS = Object.freeze([
  {
    label: '번호표 발급',
    columns: [
      { key: 'ticketRequests', label: '요청 수' },
      { key: 'ticketSucceeded', label: '성공 수' },
      { key: 'ticketRejected', label: '거절(503) 수' },
      { key: 'ticketP50Ms', label: '응답 p50', unit: 'ms' },
      { key: 'ticketP99Ms', label: '응답 p99', unit: 'ms' },
    ],
  },
  {
    label: '대기열',
    columns: [
      { key: 'queueWaiting', label: '대기 인원' },
      { key: 'currentEntryNumber', label: '현재 입장 번호' },
    ],
  },
  {
    label: '예약',
    columns: [
      { key: 'reservationRequests', label: '요청 수' },
      { key: 'reservationSucceeded', label: '성공 수' },
      { key: 'reservationSoldOut', label: '매진 응답 수' },
      { key: 'reservationP50Ms', label: '응답 p50', unit: 'ms' },
      { key: 'reservationP99Ms', label: '응답 p99', unit: 'ms' },
    ],
  },
  {
    label: '서버와 저장소',
    columns: [
      { key: 'serverErrors', label: '5xx 수' },
      { key: 'dbConnectionWaits', label: 'DB 커넥션 대기 수' },
      { key: 'redisResponseMs', label: 'Redis 응답 시간', unit: 'ms' },
    ],
  },
]);

/** 묶음 순서대로 편 칸 목록 */
export const METRIC_COLUMNS = Object.freeze(METRIC_GROUPS.flatMap((group) => group.columns));

const NUMBER_FORMAT = new Intl.NumberFormat('ko-KR');

/**
 * 표의 숫자. 값이 없거나 숫자가 아니면 "–"
 * @param {unknown} value
 * @returns {string}
 */
export const formatMetric = (value) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '–';
  return NUMBER_FORMAT.format(value);
};

/**
 * 리포트 구간. 날짜는 시작 시각의 한국 날짜다.
 * @param {string} from
 * @param {string} to
 * @returns {string} 12.20(일) 14:00–14:05
 */
export const formatReportRange = (from, to) => formatVisit(from, to);

// 목록의 상태 표시. 끝난 리포트는 표시하지 않는다
const STATUS_BADGE = Object.freeze({
  ANALYZING: { label: '분석 중', tone: 'primary' },
  FAILED: { label: 'AI 해석 없음', tone: 'muted' },
});

/**
 * @param {string} aiStatus
 * @returns {{ label: string, tone: string } | null}
 */
export const reportBadge = (aiStatus) => STATUS_BADGE[aiStatus] ?? null;

/**
 * AI 해석이 끝나지 않은 리포트가 있는가. 있으면 목록과 상세를 다시 조회한다.
 * @param {{ aiStatus: string }[]} reports
 * @returns {boolean}
 */
export const hasAnalyzing = (reports) => reports.some((report) => report.aiStatus === 'ANALYZING');

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isTextList = (value) => Array.isArray(value) && value.every(isText);
const isPhase = (phase) => isText(phase?.from) && isText(phase?.to) && isText(phase?.situation);

/**
 * AI의 답이 형식(02-screens FN-15 "AI의 답 형식")에 맞는가. 맞지 않으면 화면은 받지 못한 것으로 본다.
 * 서버가 이미 검사하지만 data의 모양을 믿지 않는다 (docs/04-resilience.md 12절).
 * @param {unknown} ai
 * @returns {boolean}
 */
export const isValidAnalysis = (ai) => isText(ai?.summary)
  && Array.isArray(ai.phases) && ai.phases.every(isPhase)
  && isText(ai.bottleneck?.where) && isTextList(ai.bottleneck?.evidence)
  && isTextList(ai.nextActions);
