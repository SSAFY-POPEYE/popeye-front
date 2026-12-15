import { HttpResponse, http } from 'msw';
import {
  POPUP_DETAILS,
  POPUP_SUMMARIES,
  SUCCESS,
  errorBody,
} from './fixtures/responses.js';
import { mockedApis } from './mockedApis.js';
import { toKstIso } from './mockTime.js';
import {
  enter,
  issueTicket,
  myStatus,
  queueStatus,
} from './queueModel.js';
import {
  myReservations,
  reservationDetail,
  reserve,
  startEntry,
  timeSlots,
} from './reservationModel.js';

// API ID별 핸들러. 응답은 mocks/fixtures의 예시를 그대로 돌려준다.
// 줄 서기, 대기, 입장(API-06~09)은 움직이는 가짜 대기열(queueModel.js)이,
// 예약 제한 시간, 시간대, 예약, 예약 조회(API-10~14)는 가짜 예약 서버(reservationModel.js)가 답한다.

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

/** 가짜 서버의 지금(밀리초) */
export const mockNowMs = () => Date.now() + mockClock.offsetMs;

/**
 * 가짜 서버의 지금 시각(에서 addMs 뒤)을 '2026-12-13T17:45:00.123+09:00' 모양으로
 * @param {number} [addMs]
 */
export const mockServerTime = (addMs = 0) => toKstIso(mockNowMs() + addMs);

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
 * 목록 응답. 요청의 page, size로 잘라 돌려준다 (03-api 1절 "페이지"). 시나리오도 이 함수를 쓴다.
 * @param {string} code 성공 code. 예: 'POPUP_LIST', 'MY_RESERVATION_LIST'
 * @param {Object[]} items 정렬된 항목 전체
 * @param {Request} request
 */
export const replyPage = (code, items, request) => {
  const params = new URL(request.url).searchParams;
  const page = Math.max(0, toInteger(params.get('page'), 0));
  const requestedSize = toInteger(params.get('size'), DEFAULT_PAGE_SIZE);
  const size = Math.min(MAX_PAGE_SIZE, Math.max(1, requestedSize));
  const totalPages = Math.ceil(items.length / size);
  return HttpResponse.json({
    code,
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
 * API-03. 시나리오도 이 함수를 쓴다.
 * @param {Object[]} items 예약 오픈 시각 순서로 정렬된 팝업 전체
 * @param {Request} request
 */
export const replyPopupPage = (items, request) => replyPage('POPUP_LIST', items, request);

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

/** 가짜 대기열의 결과({ status, body })를 응답으로 */
const fromModel = ({ status, body }) => HttpResponse.json(body, { status });

const readJson = async (request) => {
  try {
    return await request.json();
  } catch {
    return {};
  }
};

const entryTokenOf = (request) => request.headers.get('X-Entry-Token');

/**
 * API-12 요청을 가짜 예약 서버로 넘긴다. 시나리오가 응답 대신 저장만 할 때도 쓴다.
 * 본문을 읽으므로 이어서 다른 핸들러가 답해야 하면 request.clone()을 넘긴다.
 * @param {string} popupId
 * @param {Request} request
 * @returns {Promise<{ status: number, body: Object }>}
 */
export const reserveFromRequest = async (popupId, request) => {
  const { slotId } = await readJson(request);
  return reserve(popupId, {
    entryToken: entryTokenOf(request),
    idempotencyKey: request.headers.get('Idempotency-Key'),
    slotId,
  }, mockNowMs());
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
  'API-06': [
    http.get(url('/popups/:popupId/me'), ({ params }) => fromModel(
      myStatus(params.popupId, mockNowMs()),
    )),
  ],
  'API-07': [
    http.post(url('/popups/:popupId/queue/tickets'), async ({ params, request }) => fromModel(
      issueTicket(params.popupId, await readJson(request), mockNowMs()),
    )),
  ],
  'API-08': [
    http.get(url('/popups/:popupId/queue/status'), ({ params }) => fromModel(
      queueStatus(params.popupId, mockNowMs()),
    )),
  ],
  'API-09': [
    http.post(url('/popups/:popupId/entry'), async ({ params, request }) => fromModel(
      enter(params.popupId, await readJson(request), mockNowMs()),
    )),
  ],
  'API-10': [
    http.post(url('/popups/:popupId/entry/start'), ({ params, request }) => fromModel(
      startEntry(params.popupId, entryTokenOf(request), mockNowMs()),
    )),
  ],
  'API-11': [
    http.get(url('/popups/:popupId/time-slots'), ({ params, request }) => fromModel(
      timeSlots(params.popupId, entryTokenOf(request), mockNowMs()),
    )),
  ],
  'API-12': [
    http.post(url('/popups/:popupId/reservations'), async ({ params, request }) => fromModel(
      await reserveFromRequest(params.popupId, request),
    )),
  ],
  'API-13': [
    http.get(url('/reservations/:reservationId'), ({ params }) => fromModel(
      reservationDetail(params.reservationId, mockNowMs()),
    )),
  ],
  'API-14': [
    http.get(url('/members/me/reservations'), ({ request }) => replyPage(
      'MY_RESERVATION_LIST',
      myReservations(mockNowMs()),
      request,
    )),
  ],
  'API-15': [http.post(url('/host/popups'), reply('API-15'))],
  'API-16': [http.get(url('/host/popups'), reply('API-16'))],
  'API-17': [http.get(url('/host/popups/:popupId'), reply('API-17'))],
  'API-18': [http.post(url('/client-errors'), reply('API-18'))],
};

// mockedApis에 있는 API의 핸들러만 등록한다.
export const handlers = mockedApis.flatMap((apiId) => handlersByApi[apiId] ?? []);
