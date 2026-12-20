// 한국 시각 표시 (docs/03-api.md 1절 "날짜", docs/07-plan.md 2절 "표시 변환").
// 서버는 시각을 오프셋이 붙은 ISO 8601로, 날짜를 2026-12-20으로 준다.
// 기기의 시간대와 상관없이 한국 날짜와 시각으로 보여준다. 지금 시각은 serverClock.now()를 넘긴다.

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

const pad2 = (value) => String(value).padStart(2, '0');

/**
 * 시각(밀리초)을 한국 시간대의 달력 값으로 나눈다. Date의 UTC 함수만 써서 기기 시간대를 타지 않는다.
 * @param {number} ms
 */
const kstParts = (ms) => {
  const date = new Date(ms + KST_OFFSET_MS);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    weekday: WEEKDAYS[date.getUTCDay()],
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
  };
};

/**
 * 2026-12-20 같은 날짜를 달력 값으로 나눈다. 시간대가 없는 값이라 UTC 자정으로 읽는다.
 * @param {string} dateText
 */
const dateParts = (dateText) => {
  const [year, month, day] = dateText.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return {
    year,
    month,
    day,
    weekday: WEEKDAYS[date.getUTCDay()],
  };
};

const monthDay = ({ month, day, weekday }) => `${month}.${day}(${weekday})`;

const yearMonthDay = (parts) => `${parts.year}.${monthDay(parts)}`;

/**
 * 서버 시각의 한국 날짜.
 * @param {number} serverNowMs serverClock.now()
 * @returns {string} 2026-12-14
 */
export const kstDate = (serverNowMs) => {
  return new Date(serverNowMs + KST_OFFSET_MS).toISOString().slice(0, 10);
};

/**
 * 시각이 한국으로 며칠인가. 방문 시간대를 날짜로 묶을 때 쓴다.
 * @param {string} isoTime 2026-12-21T13:00:00+09:00
 * @returns {string} 2026-12-21
 */
export const kstDateOf = (isoTime) => kstDate(Date.parse(isoTime));

/**
 * @param {string} dateText 2026-12-20
 * @returns {string} 12.20(일)
 */
export const formatMonthDay = (dateText) => monthDay(dateParts(dateText));

/**
 * 운영 기간. 시작일과 종료일이 모두 올해(서버 시각의 한국 연도)면 연도를 빼고,
 * 하나라도 올해가 아니면 양쪽에 연도를 붙인다 (test-feedback T-10, 06-open-questions F-80).
 * @param {string} startDate 2026-12-20
 * @param {string} endDate 2026-12-23
 * @param {number} serverNowMs serverClock.now()
 * @returns {string} 12.20(일) – 12.23(수), 2026.12.28(월) – 2027.1.3(일)
 */
export const formatPeriod = (startDate, endDate, serverNowMs) => {
  const thisYear = kstParts(serverNowMs).year;
  const start = dateParts(startDate);
  const end = dateParts(endDate);
  if (start.year === thisYear && end.year === thisYear) {
    return `${monthDay(start)} – ${monthDay(end)}`;
  }
  return `${yearMonthDay(start)} – ${yearMonthDay(end)}`;
};

/**
 * @param {string} isoTime
 * @returns {string} 14:00
 */
export const formatTime = (isoTime) => {
  const { hour, minute } = kstParts(Date.parse(isoTime));
  return `${pad2(hour)}:${pad2(minute)}`;
};

/**
 * @param {string} isoTime
 * @returns {string} 12.15(화) 14:00
 */
export const formatDateTime = (isoTime) => {
  const parts = kstParts(Date.parse(isoTime));
  return `${monthDay(parts)} ${pad2(parts.hour)}:${pad2(parts.minute)}`;
};

/**
 * 시·분·초. 대기 화면의 "마지막 갱신"에 쓴다.
 * @param {string} isoTime
 * @returns {string} 14:03:22
 */
export const formatClock = (isoTime) => {
  const date = new Date(Date.parse(isoTime) + KST_OFFSET_MS);
  return `${formatTime(isoTime)}:${pad2(date.getUTCSeconds())}`;
};

/**
 * 방문 시간대.
 * @param {string} startsAt
 * @param {string} endsAt
 * @returns {string} 13:00–14:00
 */
export const formatTimeRange = (startsAt, endsAt) => {
  return `${formatTime(startsAt)}–${formatTime(endsAt)}`;
};

/**
 * 방문 날짜와 시간대. 방문 날짜는 기기 시간대와 상관없이 startsAt의 한국 날짜다 (FN-10).
 * @param {string} startsAt
 * @param {string} endsAt
 * @returns {string} 12.20(일) 13:00–14:00
 */
export const formatVisit = (startsAt, endsAt) => {
  return `${formatMonthDay(kstDateOf(startsAt))} ${formatTimeRange(startsAt, endsAt)}`;
};

/**
 * 예약 화면의 날짜 버튼 두 줄 (시안 Reserve).
 * @param {string} dateText 2026-12-20
 * @returns {{ label: string, weekday: string }} { label: '12.20', weekday: '일요일' }
 */
export const formatDateButton = (dateText) => {
  const { month, day, weekday } = dateParts(dateText);
  return { label: `${month}.${day}`, weekday: `${weekday}요일` };
};

/**
 * 남은 시간. 초는 올림한다 (docs/04-resilience.md 5절). 24시간 이상이면 일을 붙인다.
 * @param {number} remainingMs
 * @returns {string} 00:14:36, 6일 23:59:59
 */
export const formatCountdown = (remainingMs) => {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  const clock = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  return days > 0 ? `${days}일 ${clock}` : clock;
};

/**
 * 남은 예약 시간. 초는 올림한다 (docs/04-resilience.md 5절).
 * @param {number} remainingMs
 * @returns {string} 04:32
 */
export const formatMinutesSeconds = (remainingMs) => {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  return `${pad2(Math.floor(totalSeconds / 60))}:${pad2(totalSeconds % 60)}`;
};
