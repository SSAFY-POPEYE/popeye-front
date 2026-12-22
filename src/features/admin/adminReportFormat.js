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

const metricNumber = (value) => (
  typeof value === 'number' && Number.isFinite(value) ? value : null
);

/**
 * 표의 숫자. 값이 없거나 숫자가 아니면 "–"
 * @param {unknown} value
 * @returns {string}
 */
export const formatMetric = (value) => {
  const number = metricNumber(value);
  return number === null ? '–' : NUMBER_FORMAT.format(number);
};

/**
 * 구간마다의 값. 값이 없는 구간은 0으로 바꾸지 않고 null로 둔다.
 * @param {{ values?: Object }[]} rows
 * @param {string} key METRIC_COLUMNS의 key
 * @returns {(number|null)[]}
 */
export const metricSeries = (rows, key) => rows.map((row) => metricNumber(row.values?.[key]));

const sumOf = (numbers) => numbers.reduce((sum, number) => sum + number, 0);
const maxOf = (numbers) => numbers.reduce((max, number) => Math.max(max, number));

// 요약 카드. p99는 더하거나 평균 내면 뜻이 없어져 구간 중 최댓값을 쓴다
const SUMMARY_ITEMS = Object.freeze([
  { key: 'ticketRequests', label: '번호표 요청 합계', combine: sumOf },
  { key: 'ticketRejected', label: '번호표 거절(503) 합계', combine: sumOf },
  {
    key: 'ticketP99Ms',
    label: '번호표 응답 p99 최댓값',
    unit: 'ms',
    combine: maxOf,
  },
  { key: 'serverErrors', label: '5xx 합계', combine: sumOf },
]);

/**
 * 요약 카드에 넣을 값. 값이 없는 구간은 빼고 세고, 모든 구간에 값이 없으면 "–"다.
 * @param {{ values?: Object }[]} rows
 * @returns {{ key: string, label: string, value: string, unit: string }[]}
 */
export const summarizeMetrics = (rows) => SUMMARY_ITEMS.map(({
  key,
  label,
  unit = '',
  combine,
}) => {
  const numbers = metricSeries(rows, key).filter((number) => number !== null);
  const hasValue = numbers.length > 0;
  return {
    key,
    label,
    value: formatMetric(hasValue ? combine(numbers) : null),
    unit: hasValue ? unit : '',
  };
});

/**
 * 차트 4개와 그 안의 선. look은 선의 색과 모양이다 (AdminMetricsCharts.vue).
 * 현재 입장 번호는 대기 인원과 크기 차이가 커서 같은 축에 넣지 않는다.
 */
export const METRIC_CHARTS = Object.freeze([
  {
    key: 'ticket',
    title: '번호표 처리',
    series: [
      { key: 'ticketRequests', label: '요청', look: 'context' },
      { key: 'ticketSucceeded', label: '성공', look: 'main' },
      { key: 'ticketRejected', label: '거절(503)', look: 'rejected' },
    ],
  },
  {
    key: 'latency',
    title: '번호표 응답 시간 (ms)',
    unit: 'ms',
    series: [
      { key: 'ticketP50Ms', label: 'p50', look: 'context' },
      { key: 'ticketP99Ms', label: 'p99', look: 'main' },
    ],
  },
  {
    key: 'waiting',
    title: '대기 인원',
    series: [{ key: 'queueWaiting', label: '대기 인원', look: 'main' }],
  },
  {
    key: 'errors',
    title: '서버 오류 (5xx)',
    series: [{ key: 'serverErrors', label: '5xx', look: 'error' }],
  },
]);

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
