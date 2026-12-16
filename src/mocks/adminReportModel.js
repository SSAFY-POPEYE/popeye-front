import {
  AI_ANALYSIS,
  METRIC_ROWS,
  REPORT_DETAIL,
  errorBody,
} from './fixtures/responses.js';
import { toKstIso } from './mockTime.js';

// 관리자 리포트의 가짜 서버 (임시 계약 ADMIN-01~04, features/admin/adminReportApi.js).
// 만든 리포트를 sessionStorage에 두어 새로고침해도 남게 한다. ?mock=off로 지운다.
// 숫자 집계는 만들 때 끝내고, AI 해석은 AI_DELAY_MS 뒤에 끝난 것으로 한다.
// 실제 서버의 규칙(입력 규칙, 같은 키 같은 결과)을 흉내 낼 뿐이다. 역할(ADMIN)은 검사하지 않는다.

const STORAGE_KEY = 'popeye.mock.admin';
const FIRST_REPORT_ID = 7101;
/** AI 해석이 끝나기까지 걸리는 시간 (가짜) */
const AI_DELAY_MS = 5 * 1000;
const MINUTE_MS = 60 * 1000;
/** 한 리포트의 최대 구간 (02-screens FN-15 제안) */
const MAX_RANGE_MS = 60 * MINUTE_MS;

/**
 * 첫 AI 해석의 결과. 시나리오가 바꾼다. 두 번째부터는 언제나 COMPLETED다.
 * COMPLETED: 정상, FAILED: 시간 초과나 오류, INVALID: 형식이 틀린 답이 COMPLETED로 옴,
 * MISMATCH: 표에 없는 숫자를 근거로 듦
 */
export const AI_OUTCOME = Object.freeze({
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  INVALID: 'INVALID',
  MISMATCH: 'MISMATCH',
});

const memory = { state: null, firstAiOutcome: AI_OUTCOME.COMPLETED };

const storage = () => globalThis.sessionStorage ?? null;

// 예시 리포트 하나로 시작한다 (ADMIN-01·03 예시와 같다)
const initialState = () => ({
  reports: [{
    ...REPORT_DETAIL,
    aiAttempts: 1,
    aiReadyAt: 0,
  }],
  keys: {},
  nextId: FIRST_REPORT_ID,
});

const loadState = () => {
  if (memory.state) return memory.state;
  try {
    const saved = storage()?.getItem(STORAGE_KEY);
    memory.state = saved ? JSON.parse(saved) : initialState();
  } catch {
    memory.state = initialState();
  }
  return memory.state;
};

const saveState = (state) => {
  memory.state = state;
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 메모리에만 둔다
  }
};

/** 만든 리포트를 처음 상태로 되돌린다 (?mock=off) */
export const resetAdminModel = () => {
  memory.state = null;
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    // 메모리만 비운다
  }
};

/**
 * 첫 AI 해석의 결과를 정한다. 시나리오의 setup이 페이지를 열 때마다 부른다.
 * @param {string} outcome AI_OUTCOME의 값
 */
export const setFirstAiOutcome = (outcome) => {
  memory.firstAiOutcome = outcome;
};

// 형식이 틀린 AI 답 (summary가 글자가 아니고 phases가 없다)
const INVALID_AI = { summary: 42, bottleneck: '번호표 발급' };

/** AI 해석이 끝났으면 결과를 넣는다 */
const settle = (report, nowMs) => {
  if (report.aiStatus !== 'ANALYZING' || nowMs < report.aiReadyAt) return report;
  const outcome = report.aiAttempts === 1 ? memory.firstAiOutcome : AI_OUTCOME.COMPLETED;
  if (outcome === AI_OUTCOME.FAILED) {
    return {
      ...report,
      aiStatus: 'FAILED',
      ai: null,
      evidenceMismatch: false,
    };
  }
  return {
    ...report,
    aiStatus: 'COMPLETED',
    ai: outcome === AI_OUTCOME.INVALID ? INVALID_AI : AI_ANALYSIS,
    evidenceMismatch: outcome === AI_OUTCOME.MISMATCH,
  };
};

/** 모든 리포트의 AI 해석 상태를 지금 시각에 맞춘다 */
const settleAll = (nowMs) => {
  const state = loadState();
  const reports = state.reports.map((report) => settle(report, nowMs));
  const changed = reports.some((report, index) => report !== state.reports[index]);
  if (changed) saveState({ ...state, reports });
  return reports;
};

const summaryOf = ({
  reportId,
  memo,
  from,
  to,
  createdAt,
  aiStatus,
}) => ({
  reportId,
  memo,
  from,
  to,
  createdAt,
  aiStatus,
});

// 가짜 서버만 쓰는 값(aiAttempts, aiReadyAt)은 응답에 넣지 않는다
const detailOf = (report) => ({
  ...summaryOf(report),
  metrics: report.metrics,
  ai: report.ai,
  evidenceMismatch: report.evidenceMismatch,
});

const notFound = () => ({
  status: 404,
  body: errorBody('REPORT_NOT_FOUND', { message: '찾을 수 없는 리포트예요.' }),
});

const timeOf = (value) => (typeof value === 'string' ? Date.parse(value) : Number.NaN);

/** 서버의 입력 규칙 (02-screens FN-15 "구간을 잘못 고름") */
const validate = (body, nowMs) => {
  const fieldErrors = [];
  const from = timeOf(body.from);
  const to = timeOf(body.to);
  if (Number.isNaN(from)) fieldErrors.push({ field: 'from', reason: '시작 시각을 확인해 주세요.' });
  if (Number.isNaN(to)) {
    fieldErrors.push({ field: 'to', reason: '끝 시각을 확인해 주세요.' });
  } else if (!Number.isNaN(from) && to <= from) {
    fieldErrors.push({ field: 'to', reason: '끝 시각은 시작 시각보다 늦어야 해요.' });
  } else if (to > nowMs) {
    fieldErrors.push({ field: 'to', reason: '지금보다 이른 시각을 입력해 주세요.' });
  } else if (!Number.isNaN(from) && to - from > MAX_RANGE_MS) {
    fieldErrors.push({ field: 'to', reason: '구간은 60분 이하로 골라 주세요.' });
  }
  if (typeof body.memo !== 'string' || body.memo.trim() === '') {
    fieldErrors.push({ field: 'memo', reason: '메모를 입력해 주세요.' });
  }
  return fieldErrors;
};

/** 구간을 1분씩 나눠 예시 숫자를 돌려 가며 채운다 */
const metricRowsOf = (fromMs, toMs) => {
  const count = Math.max(1, Math.ceil((toMs - fromMs) / MINUTE_MS));
  return Array.from({ length: count }, (item, index) => {
    const startMs = fromMs + index * MINUTE_MS;
    return {
      from: toKstIso(startMs),
      to: toKstIso(Math.min(startMs + MINUTE_MS, toMs)),
      values: { ...METRIC_ROWS[index % METRIC_ROWS.length].values },
    };
  });
};

const aiState = (status, report) => ({
  status,
  body: {
    code: status === 202 ? 'ADMIN_REPORT_AI_STARTED' : 'ADMIN_REPORT_CREATED',
    data: { reportId: report.reportId, aiStatus: report.aiStatus },
  },
});

/**
 * ADMIN-02 리포트 만들기. 같은 키와 같은 본문이면 처음 만든 리포트를 200으로, 다른 본문이면 409.
 * @param {Object} body
 * @param {string|null} idempotencyKey
 * @param {number} nowMs
 * @returns {{ status: number, body: Object }}
 */
export const createReport = (body, idempotencyKey, nowMs) => {
  const reports = settleAll(nowMs);
  const state = loadState();
  const bodyText = JSON.stringify(body);
  const previous = idempotencyKey ? state.keys[idempotencyKey] : null;
  if (previous) {
    if (previous.body !== bodyText) {
      return {
        status: 409,
        body: errorBody('IDEMPOTENCY_KEY_REUSED', { message: '같은 키로 다른 내용을 보냈어요.' }),
      };
    }
    return aiState(200, reports.find((report) => report.reportId === previous.reportId));
  }
  const fieldErrors = validate(body, nowMs);
  if (fieldErrors.length > 0) {
    return {
      status: 400,
      body: errorBody('VALIDATION_FAILED', { message: '입력한 내용을 확인해 주세요.', fieldErrors }),
    };
  }
  const reportId = String(state.nextId);
  const report = {
    reportId,
    memo: body.memo.trim(),
    from: body.from,
    to: body.to,
    createdAt: toKstIso(nowMs),
    aiStatus: 'ANALYZING',
    metrics: { rows: metricRowsOf(timeOf(body.from), timeOf(body.to)) },
    ai: null,
    evidenceMismatch: false,
    aiAttempts: 1,
    aiReadyAt: nowMs + AI_DELAY_MS,
  };
  saveState({
    reports: [...reports, report],
    keys: idempotencyKey
      ? { ...state.keys, [idempotencyKey]: { body: bodyText, reportId } }
      : state.keys,
    nextId: state.nextId + 1,
  });
  return aiState(201, report);
};

/**
 * ADMIN-01 리포트 목록. 만든 시각 내림차순.
 * @param {number} nowMs
 */
export const reportList = (nowMs) => [...settleAll(nowMs)]
  .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  .map(summaryOf);

/**
 * ADMIN-03 리포트 상세. 없으면 404 REPORT_NOT_FOUND.
 * @param {string} reportId
 * @param {number} nowMs
 * @returns {{ status: number, body: Object }}
 */
export const reportDetail = (reportId, nowMs) => {
  const report = settleAll(nowMs).find((item) => item.reportId === reportId);
  if (!report) return notFound();
  return { status: 200, body: { code: 'ADMIN_REPORT_DETAIL', data: detailOf(report) } };
};

/**
 * ADMIN-04 AI 해석 다시 받기. 이미 해석하는 중이면 같은 응답을 준다.
 * @param {string} reportId
 * @param {number} nowMs
 * @returns {{ status: number, body: Object }}
 */
export const requestAiAnalysis = (reportId, nowMs) => {
  const reports = settleAll(nowMs);
  const report = reports.find((item) => item.reportId === reportId);
  if (!report) return notFound();
  if (report.aiStatus === 'ANALYZING') return aiState(202, report);
  const restarted = {
    ...report,
    aiStatus: 'ANALYZING',
    ai: null,
    evidenceMismatch: false,
    aiAttempts: report.aiAttempts + 1,
    aiReadyAt: nowMs + AI_DELAY_MS,
  };
  saveState({
    ...loadState(),
    reports: reports.map((item) => (item.reportId === reportId ? restarted : item)),
  });
  return aiState(202, restarted);
};
