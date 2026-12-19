import { kstDate } from '@/shared/time/kst.js';

// 팝업 등록의 입력 검사와 보낼 본문 (docs/02-screens.md FN-13, docs/03-api.md API-15).
// 화면에서 먼저 검사하고(회원가입 F-15와 같이), 서버의 fieldErrors도 같은 칸 아래에 보여준다.
// 최종 판단은 서버가 한다. 입력 상한은 검사하지 않는다 (06-open-questions C-11).
// 운영 시작일의 하한(오늘)만 화면에서 임시로 검사한다. 서버는 지난 날짜도 받는다 (06 F-80, T-10).
// 시각은 모두 한국 시간이다. 날짜와 시각을 합쳐 +09:00이 붙은 시각으로 보낸다.

const DATE_PATTERN = /^(\d{4})[.-](\d{1,2})[.-](\d{1,2})$/;
const TIME_PATTERN = /^(\d{1,2}):(\d{2})$/;
const DATE_TIME_PATTERN = /^(\S+)\s+(\S+)$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const KST_SUFFIX = ':00+09:00';

// 문구. 시안 HostNewError에 있는 것과, 없어서 같은 말투로 새로 쓴 것 (06-open-questions F-60).
// 날짜·시각은 브라우저 기본 입력이라 다 채우지 않으면 값이 비어 있다. 그래서 "입력해 주세요"다 (F-83)
const MESSAGE = Object.freeze({
  name: '이름을 입력해 주세요',
  location: '장소를 입력해 주세요',
  description: '소개를 입력해 주세요',
  dateFormat: '날짜를 입력해 주세요',
  dateTimeFormat: '날짜와 시각을 입력해 주세요',
  startPast: '오늘 이후의 날짜를 입력해 주세요',
  timeFormat: '시각을 입력해 주세요',
  endDate: '종료일은 시작일과 같거나 늦어야 해요',
  opensPast: '지금보다 늦은 시각을 입력해 주세요',
  companions: '0 이상의 숫자로 입력해 주세요',
  noSlots: '방문 시간대를 하나 이상 추가해 주세요',
  outOfPeriod: '운영 기간 안의 날짜를 입력해 주세요',
  endTime: '종료 시각은 시작 시각보다 늦어야 해요',
  capacity: '정원은 1건 이상이어야 해요',
});

/** 위쪽 칸의 이름. API-15 본문과 fieldErrors의 field와 같다. 화면 순서이기도 하다 */
export const HOST_POPUP_FIELDS = Object.freeze([
  'name',
  'location',
  'description',
  'operationStartDate',
  'operationEndDate',
  'bookingOpensAt',
  'maxCompanions',
]);

/** 시간대 행의 칸 이름. 화면 순서다 */
export const TIME_SLOT_FIELDS = Object.freeze(['date', 'startTime', 'endTime', 'capacity']);

/**
 * @typedef {Object} TimeSlotRow 화면에 입력한 그대로의 시간대 한 줄
 * @property {number} id 화면에서만 쓰는 행 번호. 지워도 다른 행의 값이 섞이지 않게
 * @property {string} date 2026-12-26 (type="date"의 값)
 * @property {string} startTime 11:00 (type="time"의 값)
 * @property {string} endTime 12:30
 * @property {string} capacity
 */

/**
 * @typedef {Object} RowError
 * @property {string} message 행 아래에 보여줄 문구 (첫 번째 문제)
 * @property {string[]} invalid 빨갛게 표시할 칸 (TIME_SLOT_FIELDS)
 */

/**
 * @typedef {Object} FormErrors
 * @property {Partial<Record<string, string>>} fields 위쪽 칸과 timeSlots(시간대 전체)의 문구
 * @property {Record<number, RowError>} rows 행 id별 문구
 */

/**
 * @param {number} id
 * @returns {TimeSlotRow}
 */
export const emptyTimeSlot = (id) => ({
  id,
  date: '',
  startTime: '',
  endTime: '',
  capacity: '',
});

/**
 * 날짜 입력을 2026-12-26 모양으로 바꾼다. 없는 날짜(2월 30일)나 다른 모양이면 null.
 * @param {string} text 2026.12.26 또는 2026-12-26
 * @returns {string|null}
 */
export const parseDate = (text) => {
  const match = DATE_PATTERN.exec(text.trim());
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid = date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
  return valid ? date.toISOString().slice(0, 10) : null;
};

/**
 * 시각 입력을 11:00 모양으로 바꾼다. 00:00~23:59가 아니면 null.
 * @param {string} text
 * @returns {string|null}
 */
export const parseTime = (text) => {
  const match = TIME_PATTERN.exec(text.trim());
  if (!match) return null;
  const [hour, minute] = match.slice(1).map(Number);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
};

/**
 * 날짜와 시각을 합쳐 한국 시간 시각으로 만든다.
 * @param {string} date 2026-12-26
 * @param {string} time 11:00
 * @returns {string} 2026-12-26T11:00:00+09:00
 */
export const toKstTime = (date, time) => `${date}T${time}${KST_SUFFIX}`;

/**
 * 예약 오픈 시각 입력을 한국 시간 시각으로 바꾼다. 모양이 다르면 null.
 * @param {string} text 2026-12-19 12:00 (DateTimeField의 값. 2026.12.19 12:00도 받는다)
 * @returns {string|null}
 */
export const parseDateTime = (text) => {
  const match = DATE_TIME_PATTERN.exec(text.trim());
  if (!match) return null;
  const date = parseDate(match[1]);
  const time = parseTime(match[2]);
  return date && time ? toKstTime(date, time) : null;
};

const parseWholeNumber = (text) => {
  const value = text.trim();
  return WHOLE_NUMBER_PATTERN.test(value) ? Number(value) : null;
};

/** "12.26 11:00". 오픈 시각 문구에 쓴다 (시안 HostNewError) */
const shortLabel = (date, time) => {
  const [, month, day] = date.split('-').map(Number);
  return `${month}.${day} ${time}`;
};

/**
 * 시간대 행을 읽는다. 읽을 수 없는 칸은 invalid에 담는다.
 * @param {TimeSlotRow} row
 */
const readRow = (row) => {
  const date = parseDate(row.date);
  const startTime = parseTime(row.startTime);
  const endTime = parseTime(row.endTime);
  const capacity = parseWholeNumber(row.capacity);
  const problems = [
    !date && { field: 'date', message: MESSAGE.dateFormat },
    !startTime && { field: 'startTime', message: MESSAGE.timeFormat },
    !endTime && { field: 'endTime', message: MESSAGE.timeFormat },
    (capacity === null || capacity < 1) && { field: 'capacity', message: MESSAGE.capacity },
  ].filter(Boolean);
  const timed = date && startTime && endTime;
  return {
    id: row.id,
    date,
    startTime,
    problems,
    startMs: timed ? Date.parse(toKstTime(date, startTime)) : null,
    endMs: timed ? Date.parse(toKstTime(date, endTime)) : null,
  };
};

/**
 * 시간대 행마다 규칙을 검사한다. 운영 기간 안, 종료가 시작보다 늦음, 앞 행과 겹치지 않음(끝과 다음
 * 시작이 같은 것은 허용), 정원 1건 이상.
 * @param {ReturnType<typeof readRow>[]} rows
 * @param {{ start: string, end: string } | null} period 읽을 수 있는 운영 기간
 * @returns {Record<number, RowError>}
 */
const rowErrors = (rows, period) => Object.fromEntries(rows.flatMap((row, index) => {
  const problems = [...row.problems];
  if (row.date && period && (row.date < period.start || row.date > period.end)) {
    problems.unshift({ field: 'date', message: MESSAGE.outOfPeriod });
  }
  if (row.startMs !== null && row.endMs <= row.startMs) {
    problems.unshift({ field: 'endTime', message: MESSAGE.endTime });
  } else if (row.startMs !== null) {
    const overlapped = rows.slice(0, index).findIndex((other) => {
      return other.startMs !== null && other.endMs > other.startMs
        && row.startMs < other.endMs && other.startMs < row.endMs;
    });
    if (overlapped >= 0) {
      const message = `${overlapped + 1}번 시간대와 겹쳐요`;
      problems.unshift(
        { field: 'startTime', message },
        { field: 'endTime', message },
      );
    }
  }
  if (problems.length === 0) return [];
  return [[row.id, {
    message: problems[0].message,
    invalid: [...new Set(problems.map((problem) => problem.field))],
  }]];
}));

/**
 * 틀린 칸과 문구를 돌려준다. 모두 맞으면 fields와 rows가 빈 객체다.
 * @param {Object} form 화면에 입력한 그대로의 값 (timeSlots는 TimeSlotRow[])
 * @param {number} serverNowMs serverClock.now(). 운영 시작일은 오늘(한국 날짜)이거나 그 뒤여야 하고,
 *   예약 오픈 시각은 지금보다 늦어야 한다
 * @returns {FormErrors}
 */
export const validateHostPopup = (form, serverNowMs) => {
  const fields = {};
  ['name', 'location', 'description'].forEach((field) => {
    if (!form[field].trim()) fields[field] = MESSAGE[field];
  });

  const start = parseDate(form.operationStartDate);
  const end = parseDate(form.operationEndDate);
  if (!start) {
    fields.operationStartDate = MESSAGE.dateFormat;
  } else if (start < kstDate(serverNowMs)) {
    fields.operationStartDate = MESSAGE.startPast;
  }
  if (!end) fields.operationEndDate = MESSAGE.dateFormat;
  if (start && end && end < start) fields.operationEndDate = MESSAGE.endDate;
  const period = start && end && end >= start ? { start, end } : null;

  if (parseWholeNumber(form.maxCompanions) === null) fields.maxCompanions = MESSAGE.companions;

  const rows = form.timeSlots.map(readRow);
  if (rows.length === 0) fields.timeSlots = MESSAGE.noSlots;

  const opensAt = parseDateTime(form.bookingOpensAt);
  const earliest = rows
    .filter((row) => row.startMs !== null)
    .sort((a, b) => a.startMs - b.startMs)[0];
  if (!opensAt) {
    fields.bookingOpensAt = MESSAGE.dateTimeFormat;
  } else if (Date.parse(opensAt) <= serverNowMs) {
    fields.bookingOpensAt = MESSAGE.opensPast;
  } else if (earliest && Date.parse(opensAt) >= earliest.startMs) {
    const label = shortLabel(earliest.date, earliest.startTime);
    fields.bookingOpensAt = `가장 이른 방문 시간대(${label})보다 빨라야 해요`;
  }

  return { fields, rows: rowErrors(rows, period) };
};

const filled = (text) => text.trim() !== '';

/**
 * 작성 중인가. 위쪽 칸이나 시간대 행의 칸에 공백이 아닌 글자가 하나라도 있으면 true.
 * 빈 시간대 행을 더하거나 지운 것만으로는 false다. 나가기 확인 창을 띄울지 정한다 (06 F-82, T-12).
 * @param {Object} form 화면에 입력한 그대로의 값 (timeSlots는 TimeSlotRow[])
 * @returns {boolean}
 */
export const hasInput = (form) => {
  return HOST_POPUP_FIELDS.some((field) => filled(form[field]))
    || form.timeSlots.some((row) => TIME_SLOT_FIELDS.some((field) => filled(row[field])));
};

/**
 * 오류가 하나라도 있는가.
 * @param {FormErrors} errors
 * @returns {boolean}
 */
export const hasErrors = ({ fields, rows }) => {
  return Object.keys(fields).length > 0 || Object.keys(rows).length > 0;
};

/**
 * API-15에 보낼 본문. validateHostPopup을 통과한 값만 넘긴다.
 * @param {Object} form
 * @returns {import('@/shared/api/endpoints.js').HostPopupBody}
 */
export const toHostPopupBody = (form) => ({
  name: form.name.trim(),
  location: form.location.trim(),
  description: form.description.trim(),
  operationStartDate: parseDate(form.operationStartDate),
  operationEndDate: parseDate(form.operationEndDate),
  bookingOpensAt: parseDateTime(form.bookingOpensAt),
  maxCompanions: parseWholeNumber(form.maxCompanions),
  timeSlots: form.timeSlots.map((row) => {
    const date = parseDate(row.date);
    return {
      startsAt: toKstTime(date, parseTime(row.startTime)),
      endsAt: toKstTime(date, parseTime(row.endTime)),
      capacity: parseWholeNumber(row.capacity),
    };
  }),
});

const SLOT_PATH = /^timeSlots\[(\d+)\]\.(\w+)$/;
// 서버 본문의 시간대 필드 → 화면의 칸. 날짜는 startsAt에 들어 있어 시작 칸에 붙인다
const SLOT_FIELD = Object.freeze({
  startsAt: ['startTime'],
  endsAt: ['endTime'],
  capacity: ['capacity'],
});

/**
 * 서버의 fieldErrors를 칸에 붙인다. timeSlots[0].endsAt은 첫 행의 종료 칸이다.
 * 칸을 찾지 못한 것은 rest로 돌려준다 (위쪽 띠에 보여준다).
 * @param {{ field: string, reason: string }[]} fieldErrors
 * @param {TimeSlotRow[]} timeSlots 보낼 때의 행 (순서가 본문의 순서다)
 * @returns {FormErrors & { rest: string[] }}
 */
export const fromServerErrors = (fieldErrors, timeSlots) => fieldErrors.reduce(
  (result, { field, reason }) => {
    if (HOST_POPUP_FIELDS.includes(field) || field === 'timeSlots') {
      return { ...result, fields: { ...result.fields, [field]: result.fields[field] ?? reason } };
    }
    const match = SLOT_PATH.exec(field);
    const row = match ? timeSlots[Number(match[1])] : null;
    const cells = match ? SLOT_FIELD[match[2]] : null;
    if (!row || !cells) return { ...result, rest: [...result.rest, reason] };
    const previous = result.rows[row.id];
    return {
      ...result,
      rows: {
        ...result.rows,
        [row.id]: {
          message: previous?.message ?? reason,
          invalid: [...new Set([...(previous?.invalid ?? []), ...cells])],
        },
      },
    };
  },
  { fields: {}, rows: {}, rest: [] },
);

/**
 * 최대 방문 인원 안내의 숫자. 정원이 가장 큰 시간대로 계산한다 (06-open-questions F-62).
 * 정원이나 동반 인원을 읽을 수 없으면 null.
 * @param {Object} form
 * @returns {{ capacity: number, companions: number } | null}
 */
export const capacitySummary = (form) => {
  const companions = parseWholeNumber(form.maxCompanions);
  const capacities = form.timeSlots
    .map((row) => parseWholeNumber(row.capacity))
    .filter((value) => value !== null && value >= 1);
  if (companions === null || capacities.length === 0) return null;
  return { capacity: Math.max(...capacities), companions };
};
