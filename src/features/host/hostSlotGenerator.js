import { TIME_SLOT_MAX } from '@/shared/config.js';
import { TIME_SLOT_FIELDS, parseTime } from './hostPopupForm.js';

// 방문 시간대 한 번에 만들기의 검사와 행 계산 (docs/02-screens.md FN-13). 화면은 HostSlotGenerator.vue다.
// 운영 기간의 날짜마다 하루 시작~종료 시각을 간격으로 나눈다. 나누어떨어지지 않고 남는 시간은 버린다.
// 날짜는 한국 날짜를 적은 문자열(2026-12-26)이다. 시간대가 없는 값이라 UTC 자정으로만 읽고 써서
// PC 시간대가 달라도 하루가 밀리지 않는다.

const DAY_MS = 24 * 60 * 60 * 1000;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

// 앞의 셋은 계획의 문구다. 시각·종료일·정원은 hostPopupForm.js와 같은 문구를 쓴다
const MESSAGE = Object.freeze({
  noPeriod: '운영 시작일과 종료일을 먼저 입력해 주세요',
  tooMany: `시간대는 ${TIME_SLOT_MAX}개까지 만들 수 있어요. 간격을 늘리거나 운영 기간을 줄여 주세요`,
  tooShort: '하루 운영 시간이 간격보다 짧아요',
  endDate: '종료일은 시작일과 같거나 늦어야 해요',
  timeFormat: '시각을 입력해 주세요',
  endTime: '종료 시각은 시작 시각보다 늦어야 해요',
  capacity: '정원은 1건 이상이어야 해요',
});

/**
 * @typedef {Object} SlotSettings 화면에 입력한 그대로의 값
 * @property {string} startTime 하루 시작 시각 10:00 (type="time"의 값)
 * @property {string} endTime 하루 종료 시각 20:00
 * @property {number} intervalMinutes 간격(분)
 * @property {string} capacity 시간대마다의 정원
 */

/**
 * @typedef {Object} OperationPeriod 운영 기간. 읽을 수 없는 날짜는 빈 문자열
 * @property {string} startDate 2026-12-26
 * @property {string} endDate 2027-01-08
 */

const pad2 = (value) => String(value).padStart(2, '0');

const range = (length) => [...Array(length).keys()];

const toDayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

const toDate = (dayNumber) => new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);

const toMinutes = (time) => {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
};

const toTime = (minutes) => `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;

const countDays = ({ startDate, endDate }) => toDayNumber(endDate) - toDayNumber(startDate) + 1;

/** 하루에 만들 수 있는 시간대 수. 시작·종료 시각은 읽을 수 있는 값이어야 한다 */
const countPerDay = ({ startTime, endTime, intervalMinutes }) => {
  const minutes = toMinutes(parseTime(endTime)) - toMinutes(parseTime(startTime));
  return Math.max(0, Math.floor(minutes / intervalMinutes));
};

const endTimeProblem = (settings) => {
  const startTime = parseTime(settings.startTime);
  const endTime = parseTime(settings.endTime);
  if (!endTime) return MESSAGE.timeFormat;
  if (!startTime) return '';
  if (endTime <= startTime) return MESSAGE.endTime;
  return countPerDay(settings) === 0 ? MESSAGE.tooShort : '';
};

/**
 * 만들기 전에 검사한다. 행을 만들지 않고 수만 센다 (연도를 잘못 넣어 기간이 수백 년이어도 멈추지 않게).
 * @param {SlotSettings} settings
 * @param {OperationPeriod} period
 * @returns {{ startTime: string, endTime: string, capacity: string, common: string }}
 *   칸별 문구와 전체 문구(common). 문제가 없으면 빈 문자열
 */
export const checkSlotSettings = (settings, period) => {
  const startTime = parseTime(settings.startTime) ? '' : MESSAGE.timeFormat;
  const endTime = endTimeProblem(settings);
  const capacity = settings.capacity.trim();
  const capacityOk = WHOLE_NUMBER_PATTERN.test(capacity) && Number(capacity) >= 1;

  const commonProblem = () => {
    if (!period.startDate || !period.endDate) return MESSAGE.noPeriod;
    if (period.endDate < period.startDate) return MESSAGE.endDate;
    if (startTime || endTime) return '';
    return countPerDay(settings) * countDays(period) > TIME_SLOT_MAX ? MESSAGE.tooMany : '';
  };

  return {
    startTime,
    endTime,
    capacity: capacityOk ? '' : MESSAGE.capacity,
    common: commonProblem(),
  };
};

/**
 * 시간대를 만든다. checkSlotSettings를 통과한 값만 넘긴다. 행 id는 화면이 붙인다.
 * @param {SlotSettings} settings
 * @param {OperationPeriod} period
 * @returns {Omit<import('./hostPopupForm.js').TimeSlotRow, 'id'>[]} 날짜, 시작 시각 순서
 */
export const generateTimeSlots = (settings, period) => {
  const { intervalMinutes } = settings;
  const capacity = settings.capacity.trim();
  const firstDay = toDayNumber(period.startDate);
  const openMinutes = toMinutes(parseTime(settings.startTime));
  const starts = range(countPerDay(settings)).map((index) => openMinutes + index * intervalMinutes);
  return range(countDays(period)).flatMap((day) => {
    const date = toDate(firstDay + day);
    return starts.map((start) => ({
      date,
      startTime: toTime(start),
      endTime: toTime(start + intervalMinutes),
      capacity,
    }));
  });
};

/**
 * 입력한 행의 수. 네 칸 중 하나라도 공백이 아닌 글자가 있으면 센다. 빈 행은 바뀌어도 잃는 것이 없어 세지 않는다.
 * @param {import('./hostPopupForm.js').TimeSlotRow[]} rows
 * @returns {number}
 */
export const countFilledRows = (rows) => rows.filter((row) => {
  return TIME_SLOT_FIELDS.some((field) => row[field].trim() !== '');
}).length;

/**
 * @param {number} minutes
 * @returns {string} 30분, 1시간, 1시간 30분
 */
export const formatInterval = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 && `${hours}시간`, rest > 0 && `${rest}분`].filter(Boolean).join(' ');
};
