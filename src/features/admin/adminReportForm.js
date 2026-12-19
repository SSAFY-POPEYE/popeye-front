import { ADMIN_REPORT_MAX_MINUTES } from '@/shared/config.js';
import { parseDateTime } from '@/features/host/hostPopupForm.js';

// 리포트 만들기의 입력 검사와 보낼 본문 (docs/02-screens.md FN-15 "구간을 잘못 고름").
// 화면에서 먼저 검사하고(팝업 등록 F-60과 같이), 서버의 fieldErrors도 같은 칸 아래에 보여준다.
// 최종 판단은 서버가 한다. 시각은 팝업 등록의 예약 오픈 시각과 같이 날짜 칸 + 시각 칸(DateTimeField)으로
// 받는 한국 시간이다 (06-open-questions F-83).

const MINUTE_MS = 60 * 1000;

// 문구. 시안이 없어 같은 말투로 새로 쓴 것과 팝업 등록의 날짜와 시각 문구 (10단계 계획, F-83)
const MESSAGE = Object.freeze({
  dateTimeFormat: '날짜와 시각을 입력해 주세요',
  endBeforeStart: '끝 시각은 시작 시각보다 늦어야 해요',
  future: '지금보다 이른 시각을 입력해 주세요',
  tooLong: `구간은 ${ADMIN_REPORT_MAX_MINUTES}분 이하로 골라 주세요`,
  memo: '메모를 입력해 주세요',
});

/** 칸의 이름. 임시 계약 ADMIN-02의 본문과 fieldErrors의 field와 같다. 화면 순서이기도 하다 */
export const REPORT_FIELDS = Object.freeze(['from', 'to', 'memo']);

/**
 * @typedef {Object} ReportForm 화면에 입력한 그대로의 값
 * @property {string} from 2026-12-20 14:00 (DateTimeField의 값)
 * @property {string} to
 * @property {string} memo
 */

/** @returns {ReportForm} */
export const emptyReportForm = () => ({ from: '', to: '', memo: '' });

/**
 * 틀린 칸과 문구를 돌려준다. 모두 맞으면 빈 객체다.
 * @param {ReportForm} form
 * @param {number} serverNowMs serverClock.now(). 끝 시각은 지금보다 늦을 수 없다
 * @returns {Partial<Record<string, string>>}
 */
export const validateReportForm = (form, serverNowMs) => {
  const errors = {};
  const from = parseDateTime(form.from);
  const to = parseDateTime(form.to);
  if (!from) errors.from = MESSAGE.dateTimeFormat;
  if (!to) {
    errors.to = MESSAGE.dateTimeFormat;
  } else if (from && Date.parse(to) <= Date.parse(from)) {
    errors.to = MESSAGE.endBeforeStart;
  } else if (Date.parse(to) > serverNowMs) {
    errors.to = MESSAGE.future;
  } else if (from && Date.parse(to) - Date.parse(from) > ADMIN_REPORT_MAX_MINUTES * MINUTE_MS) {
    errors.to = MESSAGE.tooLong;
  }
  if (!form.memo.trim()) errors.memo = MESSAGE.memo;
  return errors;
};

/**
 * ADMIN-02에 보낼 본문. validateReportForm을 통과한 값만 넘긴다.
 * @param {ReportForm} form
 * @returns {import('./adminReportApi.js').ReportCreateBody}
 */
export const toReportBody = (form) => ({
  from: parseDateTime(form.from),
  to: parseDateTime(form.to),
  memo: form.memo.trim(),
});

/**
 * 서버의 fieldErrors를 칸에 붙인다. 칸을 찾지 못한 것은 rest로 돌려준다 (칸 위 띠에 보여준다).
 * @param {{ field: string, reason: string }[]} fieldErrors
 * @returns {{ fields: Partial<Record<string, string>>, rest: string[] }}
 */
export const fromServerErrors = (fieldErrors) => fieldErrors.reduce(
  (result, { field, reason }) => {
    if (!REPORT_FIELDS.includes(field)) return { ...result, rest: [...result.rest, reason] };
    return { ...result, fields: { ...result.fields, [field]: result.fields[field] ?? reason } };
  },
  { fields: {}, rest: [] },
);
