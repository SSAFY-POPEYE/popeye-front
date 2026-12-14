import { HttpResponse, http } from 'msw';
import {
  POPUP_DETAILS,
  POPUP_SUMMARIES,
  SUCCESS,
  errorBody,
} from './fixtures/responses.js';
import { mockedApis } from './mockedApis.js';

// API ID별 핸들러. 응답은 mocks/fixtures의 예시를 그대로 돌려준다.
// 상태가 바뀌는 정상 흐름(번호 증가, 입장, 예약)은 해당 기능 단계(4·5단계)에서 넣는다.

export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api';
const url = (path) => `${API_BASE}${path}`;

// 가짜 서버의 페이지 크기 (03-api 1절: 기본 20, 최대 100)
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

// 가짜 서버의 시계. 가짜 서버에게는 기기 시계가 서버 시계다.
// 시나리오가 차이를 넣으면(server-time-ahead) 모든 응답의 serverTime이 같이 움직인다.
const mockClock = { offsetMs: 0 };

/** @param {number} offsetMs */
export const setMockClockOffset = (offsetMs) => {
  mockClock.offsetMs = offsetMs;
};

/**
 * 가짜 서버의 지금 시각(에서 addMs 뒤)을 '2026-12-13T17:45:00.123+09:00' 모양으로
 * @param {number} [addMs]
 */
export const mockServerTime = (addMs = 0) => {
  const kst = new Date(Date.now() + mockClock.offsetMs + addMs + 9 * 60 * 60 * 1000);
  return `${kst.toISOString().slice(0, 23)}+09:00`;
};

/**
 * 예시의 serverTime은 2026-12-20으로 고정돼 있다. 그대로 주면 서버 시계가 그날로 맞춰지므로
 * 지금 시각으로 바꿔 준다. 시나리오도 이 함수를 쓴다.
 * @param {{ code: string, data: * }} body
 */
export const withServerTime = (body) => {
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

const toInteger = (text, fallback) => {
  const value = Number.parseInt(text ?? '', 10);
  return Number.isNaN(value) ? fallback : value;
};

/**
 * API-03. 요청의 page, size로 잘라 돌려준다. 시나리오도 이 함수를 쓴다.
 * @param {Object[]} items 예약 오픈 시각 순서로 정렬된 팝업 전체
 * @param {Request} request
 */
export const replyPopupPage = (items, request) => {
  const params = new URL(request.url).searchParams;
  const page = Math.max(0, toInteger(params.get('page'), 0));
  const requestedSize = toInteger(params.get('size'), DEFAULT_PAGE_SIZE);
  const size = Math.min(MAX_PAGE_SIZE, Math.max(1, requestedSize));
  const totalPages = Math.ceil(items.length / size);
  return HttpResponse.json({
    code: 'POPUP_LIST',
    data: {
      items: items.slice(page * size, (page + 1) * size),
      page,
      size,
      totalElements: items.length,
      totalPages,
      hasNext: page + 1 < totalPages,
    },
  });
};

/**
 * API-04. popupId로 찾고, 없으면 404 POPUP_NOT_FOUND.
 * @param {string} popupId
 * @param {Record<string, Object>} [details]
 */
export const replyPopupDetail = (popupId, details = POPUP_DETAILS) => {
  const detail = details[popupId];
  if (!detail) {
    return HttpResponse.json(
      errorBody('POPUP_NOT_FOUND', { message: '찾을 수 없는 팝업이에요.' }),
      { status: 404 },
    );
  }
  return HttpResponse.json({ code: 'POPUP_DETAIL', data: detail });
};

const handlersByApi = {
  'API-01': [http.post(url('/auth/signup'), reply('API-01'))],
  'API-02': [http.post(url('/auth/login'), reply('API-02'))],
  'API-03': [
    http.get(url('/popups'), ({ request }) => replyPopupPage(POPUP_SUMMARIES, request)),
  ],
  'API-04': [
    http.get(url('/popups/:popupId'), ({ params }) => replyPopupDetail(params.popupId)),
  ],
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
