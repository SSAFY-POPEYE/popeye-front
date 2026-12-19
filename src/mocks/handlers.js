import { HttpResponse, http } from 'msw';
import {
  POPUP_DETAILS,
  POPUP_SUMMARIES,
  SUCCESS,
  errorBody,
} from './fixtures/responses.js';
import {
  createReport,
  reportDetail,
  reportList,
  requestAiAnalysis,
} from './adminReportModel.js';
import {
  createHostPopup,
  hostPopupDetail,
  hostPopupList,
  publicDetails,
  publicSummaries,
} from './hostModel.js';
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
// 예약 제한 시간, 시간대, 예약, 예약 조회(API-10~14)는 가짜 예약 서버(reservationModel.js)가,
// 팝업 등록과 관리하는 팝업(API-15~17)은 가짜 등록 서버(hostModel.js)가 답한다.
// 등록한 팝업은 공개 목록과 상세(API-03, 04)에도 나온다.
// 관리자 리포트의 임시 계약(ADMIN-01~04)은 가짜 리포트 서버(adminReportModel.js)가 답한다.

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

/**
 * API-15 요청을 가짜 등록 서버로 넘긴다. 시나리오가 응답 대신 저장만 할 때도 쓴다.
 * 본문을 읽으므로 이어서 다른 핸들러가 답해야 하면 request.clone()을 넘긴다.
 * @param {Request} request
 * @returns {Promise<{ status: number, body: Object }>}
 */
export const createHostPopupFromRequest = async (request) => createHostPopup(
  await readJson(request),
  request.headers.get('Idempotency-Key'),
  mockNowMs(),
);

/**
 * ADMIN-02 요청을 가짜 리포트 서버로 넘긴다. 시나리오가 응답 대신 저장만 할 때도 쓴다.
 * 본문을 읽으므로 이어서 다른 핸들러가 답해야 하면 request.clone()을 넘긴다.
 * @param {Request} request
 * @returns {Promise<{ status: number, body: Object }>}
 */
export const createReportFromRequest = async (request) => createReport(
  await readJson(request),
  request.headers.get('Idempotency-Key'),
  mockNowMs(),
);

/** 공개 목록의 순서: 예약 오픈 시각이 빠른 순, 같으면 popupId 순 (03-api API-03) */
const byOpensAt = (items) => [...items].sort((a, b) => {
  return Date.parse(a.bookingOpensAt) - Date.parse(b.bookingOpensAt)
    || a.popupId.localeCompare(b.popupId);
});

const handlersByApi = {
  'API-01': [http.post(url('/auth/signup'), reply('API-01'))],
  'API-02': [http.post(url('/auth/login'), reply('API-02'))],
  'API-03': [
    http.get(url('/popups'), ({ request }) => replyPopupPage(
      byOpensAt([...POPUP_SUMMARIES, ...publicSummaries(mockNowMs())]),
      request,
    )),
  ],
  'API-04': [
    http.get(url('/popups/:popupId'), ({ params }) => replyPopupDetail(
      params.popupId,
      { ...POPUP_DETAILS, ...publicDetails(mockNowMs()) },
    )),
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
  'API-15': [
    http.post(url('/host/popups'), async ({ request }) => fromModel(
      await createHostPopupFromRequest(request),
    )),
  ],
  'API-16': [
    http.get(url('/host/popups'), ({ request }) => replyPage(
      'HOST_POPUP_LIST',
      hostPopupList(mockNowMs()),
      request,
    )),
  ],
  'API-17': [
    http.get(url('/host/popups/:popupId'), ({ params }) => fromModel(
      hostPopupDetail(params.popupId, mockNowMs()),
    )),
  ],
  'API-18': [http.post(url('/client-errors'), reply('API-18'))],
  'ADMIN-01': [
    http.get(url('/admin/reports'), ({ request }) => replyPage(
      'ADMIN_REPORT_LIST',
      reportList(mockNowMs()),
      request,
    )),
  ],
  'ADMIN-02': [
    http.post(url('/admin/reports'), async ({ request }) => fromModel(
      await createReportFromRequest(request),
    )),
  ],
  'ADMIN-03': [
    http.get(url('/admin/reports/:reportId'), ({ params }) => fromModel(
      reportDetail(params.reportId, mockNowMs()),
    )),
  ],
  'ADMIN-04': [
    http.post(url('/admin/reports/:reportId/ai-analysis'), ({ params }) => fromModel(
      requestAiAnalysis(params.reportId, mockNowMs()),
    )),
  ],
};

// 평소에는 mockedApis에 있는 API의 핸들러만 등록한다.
export const handlers = mockedApis.flatMap((apiId) => handlersByApi[apiId] ?? []);

// 실패 시나리오(?mock=)를 고르면 실제 서버에 붙인 API까지 모두 MSW가 답한다.
// 시나리오는 예시 팝업(501, 502)과 가짜 로그인을 전제로 하고, 실패 상황은 실제 서버로 만들 수 없다 (08 1절).
export const allHandlers = Object.values(handlersByApi).flat();
