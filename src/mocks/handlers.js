import { HttpResponse, http } from 'msw';
import { SUCCESS } from './fixtures/responses.js';
import { mockedApis } from './mockedApis.js';

// API ID별 핸들러. 응답은 mocks/fixtures의 예시를 그대로 돌려준다.
// 상태가 바뀌는 정상 흐름(번호 증가, 입장, 예약)은 해당 기능 단계(4·5단계)에서 넣는다.

export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api';
const url = (path) => `${API_BASE}${path}`;

// 가짜 서버의 시계. 가짜 서버에게는 기기 시계가 서버 시계다.
// 시나리오가 차이를 넣으면(server-time-ahead) 모든 응답의 serverTime이 같이 움직인다.
const mockClock = { offsetMs: 0 };

/** @param {number} offsetMs */
export const setMockClockOffset = (offsetMs) => {
  mockClock.offsetMs = offsetMs;
};

/** 가짜 서버의 지금 시각을 '2026-12-13T17:45:00.123+09:00' 모양으로 */
export const mockServerTime = () => {
  const kst = new Date(Date.now() + mockClock.offsetMs + 9 * 60 * 60 * 1000);
  return `${kst.toISOString().slice(0, 23)}+09:00`;
};

// 예시의 serverTime은 2026-12-20으로 고정돼 있다. 그대로 주면 서버 시계가 그날로 맞춰지므로
// 지금 시각으로 바꿔 준다
const withServerTime = (body) => {
  if (typeof body.data?.serverTime !== 'string') return body;
  return { ...body, data: { ...body.data, serverTime: mockServerTime() } };
};

const reply = (apiId) => () => HttpResponse.json(
  withServerTime(SUCCESS[apiId].body),
  { status: SUCCESS[apiId].status },
);

/** API-05. 시나리오도 이 함수를 쓴다 */
export const replyServerTime = () => HttpResponse.json({
  code: 'SERVER_TIME',
  data: { serverTime: mockServerTime() },
});

const handlersByApi = {
  'API-01': [http.post(url('/auth/signup'), reply('API-01'))],
  'API-02': [http.post(url('/auth/login'), reply('API-02'))],
  'API-03': [http.get(url('/popups'), reply('API-03'))],
  'API-04': [http.get(url('/popups/:popupId'), reply('API-04'))],
  'API-05': [http.get(url('/server-time'), replyServerTime)],
  'API-06': [http.get(url('/popups/:popupId/me'), reply('API-06'))],
  'API-07': [http.post(url('/popups/:popupId/queue/tickets'), reply('API-07'))],
  'API-08': [http.get(url('/popups/:popupId/queue/status'), reply('API-08'))],
  'API-09': [http.post(url('/popups/:popupId/entry'), reply('API-09'))],
  'API-10': [http.post(url('/popups/:popupId/entry/start'), reply('API-10'))],
  'API-11': [http.get(url('/popups/:popupId/time-slots'), reply('API-11'))],
  'API-12': [http.post(url('/popups/:popupId/reservations'), reply('API-12'))],
  'API-13': [http.get(url('/reservations/:reservationId'), reply('API-13'))],
  'API-14': [http.get(url('/members/me/reservations'), reply('API-14'))],
  'API-15': [http.post(url('/host/popups'), reply('API-15'))],
  'API-16': [http.get(url('/host/popups'), reply('API-16'))],
  'API-17': [http.get(url('/host/popups/:popupId'), reply('API-17'))],
  'API-18': [http.post(url('/client-errors'), reply('API-18'))],
};

// mockedApis에 있는 API의 핸들러만 등록한다.
export const handlers = mockedApis.flatMap((apiId) => handlersByApi[apiId] ?? []);
