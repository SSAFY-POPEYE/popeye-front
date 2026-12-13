import { request } from './http.js';
import { REQUEST_TYPE } from './retryPolicy.js';

// API 18개의 함수와 응답 모양 (docs/03-api.md 5·6절).
// 응답 모양은 아직 "계약 제안"이라 화면이 직접 알지 않게 여기와 mocks/fixtures에만 둔다.
// 화면 코드는 이 함수를 부르고, 기능 폴더에는 조회 훅만 둔다.

// ---------------------------------------------------------------------------
// 응답 모양

/**
 * @typedef {Object} ApiResponse
 * @property {number} status
 * @property {string|null} code 화면은 이 값으로 고른다 (CLAUDE.md 규칙 7)
 * @property {*} data
 */

/**
 * @typedef {Object} Page
 * @property {Array<*>} items
 * @property {number} page 0부터
 * @property {number} size
 * @property {number} totalElements
 * @property {number} totalPages
 * @property {boolean} hasNext
 */

/**
 * @typedef {Object} LoginData API-02
 * @property {string} accessToken
 * @property {'Bearer'} tokenType
 * @property {number} expiresInSeconds
 * @property {{ memberId: string, name: string, role: 'USER'|'ADMIN' }} member
 */

/**
 * @typedef {Object} PopupSummary API-03의 items
 * @property {string} popupId
 * @property {string} name
 * @property {string} location
 * @property {string} operationStartDate 2026-12-21
 * @property {string} operationEndDate
 * @property {string} bookingOpensAt ISO 8601
 * @property {'UPCOMING'|'OPEN'|'SOLD_OUT'|'ENDED'} status ENDED는 API-16에만 온다
 */

/**
 * @typedef {Object} TimeSlot
 * @property {string} slotId
 * @property {string} startsAt
 * @property {string} endsAt
 * @property {number} [remainingCapacity] API-11에만
 * @property {'AVAILABLE'|'SOLD_OUT'} [status] API-11에만
 * @property {number} [capacity] API-17에만
 */

/**
 * @typedef {Object} PopupDetail API-04 (API-17은 createdAt과 timeSlots[].capacity가 붙는다)
 * @property {string} popupId
 * @property {string} name
 * @property {string} location
 * @property {string} description
 * @property {string} operationStartDate
 * @property {string} operationEndDate
 * @property {string} bookingOpensAt
 * @property {number} maxCompanions
 * @property {'UPCOMING'|'OPEN'|'SOLD_OUT'|'ENDED'} status
 * @property {TimeSlot[]} timeSlots
 * @property {string} [createdAt]
 */

/**
 * @typedef {Object} Ticket
 * @property {string} ticketId
 * @property {number} number
 * @property {string} issuedAt
 * @property {string|null} calledAt 차례가 온 때 (QUEUE_READY부터)
 * @property {string|null} entryDeadlineAt 입장 기한
 */

/**
 * @typedef {Object} Entry API-09의 data
 * @property {string} popupId
 * @property {string} entryId
 * @property {string} ticketId
 * @property {string} entryToken 불투명한 문자열. 해석하지 않는다
 * @property {string} enteredAt
 * @property {string} autoStartsAt 이때부터 서버가 5분을 센다
 * @property {string|null} startedAt
 * @property {string|null} expiresAt
 * @property {number|null} remainingSeconds
 * @property {string} serverTime
 */

/**
 * @typedef {Object} MyStatusData API-06과 API-07의 data
 * @property {string} popupId
 * @property {Ticket|null} ticket
 * @property {Entry|null} entry
 * @property {string|null} reservationId
 * @property {string} serverTime
 */

/**
 * @typedef {Object} QueueStatusData API-08
 * @property {string} popupId
 * @property {number} currentEntryNumber 입장을 허용한 가장 큰 대기 번호. 호출 전이면 0
 * @property {string} observedAt 화면의 "마지막 갱신" 시각
 */

/**
 * @typedef {Object} EntryStartData API-10
 * @property {string} entryId
 * @property {string} startedAt
 * @property {string} expiresAt
 * @property {number} remainingSeconds
 * @property {string} serverTime
 */

/**
 * @typedef {Object} TimeSlotListData API-11
 * @property {string} popupId
 * @property {number} maxCompanions
 * @property {TimeSlot[]} timeSlots
 * @property {string} observedAt
 */

/**
 * @typedef {Object} ReservationResultData API-12
 * @property {string} reservationId
 * @property {string} reservationNumber
 * @property {string} popupId
 * @property {string} slotId
 * @property {string} createdAt
 */

/**
 * @typedef {Object} ReservationDetail API-13 (API-14의 items)
 * @property {string} reservationId
 * @property {string} reservationNumber
 * @property {{ popupId: string, name: string, location: string, maxCompanions: number }} popup
 * @property {TimeSlot} timeSlot
 * @property {string} createdAt
 */

/**
 * @typedef {Object} SignupBody API-01
 * @property {string} email
 * @property {string} password
 * @property {string} name
 * @property {string} birthDate 2001-01-01
 * @property {'FEMALE'|'MALE'|'UNDISCLOSED'} gender
 * @property {string} phone 숫자 10~11자리
 */

/**
 * @typedef {Object} HostPopupBody API-15
 * @property {string} name
 * @property {string} location
 * @property {string} description
 * @property {string} operationStartDate
 * @property {string} operationEndDate
 * @property {string} bookingOpensAt +09:00이 붙은 시각
 * @property {number} maxCompanions
 * @property {{ startsAt: string, endsAt: string, capacity: number }[]} timeSlots
 */

/**
 * @typedef {Object} ClientErrorBody API-18
 * @property {string} eventId UUID
 * @property {string} occurredAt
 * @property {string} pagePath 쿼리와 해시를 뺀 경로
 * @property {'RENDER_ERROR'|'SCRIPT_ERROR'|'RESOURCE_LOAD_ERROR'} errorType
 * @property {string} message
 * @property {string} [stack]
 * @property {string} [appVersion]
 */

/**
 * @typedef {Object} CallOptions
 * @property {AbortSignal} [signal] vue-query가 넘기는 signal을 그대로 넘긴다
 */

// ---------------------------------------------------------------------------
// API ID와 요청 종류 (docs/04-resilience.md 1절의 표)

const {
  SCREEN_QUERY,
  FLOW_QUERY,
  SAME_RESULT_CHANGE,
  KEYED_CHANGE,
  SIGNUP,
  CLIENT_LOG,
} = REQUEST_TYPE;

export const API = Object.freeze({
  SIGNUP: { id: 'API-01', type: SIGNUP },
  LOGIN: { id: 'API-02', type: SAME_RESULT_CHANGE },
  POPUP_LIST: { id: 'API-03', type: SCREEN_QUERY },
  POPUP_DETAIL: { id: 'API-04', type: SCREEN_QUERY },
  SERVER_TIME: { id: 'API-05', type: FLOW_QUERY },
  MY_STATUS: { id: 'API-06', type: FLOW_QUERY },
  QUEUE_TICKET: { id: 'API-07', type: SAME_RESULT_CHANGE },
  QUEUE_STATUS: { id: 'API-08', type: FLOW_QUERY },
  ENTRY: { id: 'API-09', type: SAME_RESULT_CHANGE },
  ENTRY_START: { id: 'API-10', type: SAME_RESULT_CHANGE },
  TIME_SLOTS: { id: 'API-11', type: FLOW_QUERY },
  RESERVE: { id: 'API-12', type: KEYED_CHANGE },
  RESERVATION_DETAIL: { id: 'API-13', type: SCREEN_QUERY },
  MY_RESERVATIONS: { id: 'API-14', type: SCREEN_QUERY },
  HOST_POPUP_CREATE: { id: 'API-15', type: KEYED_CHANGE },
  HOST_POPUP_LIST: { id: 'API-16', type: SCREEN_QUERY },
  HOST_POPUP_DETAIL: { id: 'API-17', type: SCREEN_QUERY },
  CLIENT_ERROR: { id: 'API-18', type: CLIENT_LOG },
});

const call = (api, options) => request({ apiId: api.id, requestType: api.type, ...options });
const segment = (value) => encodeURIComponent(value);

// ---------------------------------------------------------------------------
// 회원

/**
 * API-01 회원가입. 성공 201 SIGNUP_COMPLETED, data { memberId }
 * @param {SignupBody} body
 * @param {CallOptions} [options]
 */
export const signup = (body, { signal } = {}) => call(API.SIGNUP, {
  method: 'POST',
  path: '/auth/signup',
  body,
  signal,
});

/**
 * API-02 로그인. 성공 200 LOGIN_COMPLETED, data LoginData
 * @param {{ email: string, password: string }} body
 * @param {CallOptions} [options]
 */
export const login = (body, { signal } = {}) => call(API.LOGIN, {
  method: 'POST',
  path: '/auth/login',
  body,
  signal,
});

// ---------------------------------------------------------------------------
// 팝업 조회

/**
 * API-03 팝업 목록. data Page (items: PopupSummary[])
 * @param {{ page?: number, size?: number }} [params]
 * @param {CallOptions} [options]
 */
export const getPopups = ({ page = 0, size } = {}, { signal } = {}) => call(API.POPUP_LIST, {
  path: '/popups',
  query: size === undefined ? { page } : { page, size },
  signal,
});

/**
 * API-04 팝업 상세. data PopupDetail
 * @param {string} popupId
 * @param {CallOptions} [options]
 */
export const getPopup = (popupId, { signal } = {}) => call(API.POPUP_DETAIL, {
  path: `/popups/${segment(popupId)}`,
  signal,
});

/**
 * API-05 서버 시각. data { serverTime }
 * @param {CallOptions} [options]
 */
export const getServerTime = ({ signal } = {}) => call(API.SERVER_TIME, {
  path: '/server-time',
  signal,
});

// ---------------------------------------------------------------------------
// 줄 서기, 대기, 입장

/**
 * API-06 이 팝업에서 내 상태. code는 상태 7개 중 하나 (myStatus.js), data MyStatusData
 * @param {string} popupId
 * @param {CallOptions} [options]
 */
export const getMyStatus = (popupId, { signal } = {}) => call(API.MY_STATUS, {
  path: `/popups/${segment(popupId)}/me`,
  auth: true,
  signal,
});

/**
 * API-07 번호표 발급. 처음은 빈 본문, 다시 줄 설 때만 이전 ticketId를 보낸다 (A-8).
 * 성공 201(새 번호표) 또는 200(기존 번호표), data MyStatusData
 * @param {string} popupId
 * @param {{ requeueFromTicketId?: string }} [params]
 * @param {CallOptions} [options]
 */
export const issueTicket = (popupId, { requeueFromTicketId } = {}, { signal } = {}) => call(
  API.QUEUE_TICKET,
  {
    method: 'POST',
    path: `/popups/${segment(popupId)}/queue/tickets`,
    body: requeueFromTicketId ? { requeueFromTicketId } : {},
    auth: true,
    signal,
  },
);

/**
 * API-08 현재 입장 번호. 누구에게나 같은 요청이어야 캐시가 맞는다.
 * Authorization, 쿠키, 쿼리, 직접 만든 헤더를 붙이지 않는다 (CLAUDE.md 규칙 8).
 * @param {string} popupId
 * @param {CallOptions} [options]
 */
export const getQueueStatus = (popupId, { signal } = {}) => call(API.QUEUE_STATUS, {
  path: `/popups/${segment(popupId)}/queue/status`,
  anonymous: true,
  signal,
});

/**
 * API-09 입장. 성공 200 ENTRY_GRANTED(data Entry) 또는 RESERVATION_CONFIRMED(data { reservationId })
 * @param {string} popupId
 * @param {string} ticketId
 * @param {CallOptions} [options]
 */
export const enter = (popupId, ticketId, { signal } = {}) => call(API.ENTRY, {
  method: 'POST',
  path: `/popups/${segment(popupId)}/entry`,
  body: { ticketId },
  auth: true,
  signal,
});

// ---------------------------------------------------------------------------
// 예약

/**
 * API-10 예약 제한 시간 시작. 본문 없음. data EntryStartData
 * @param {string} popupId
 * @param {CallOptions} [options]
 */
export const startEntry = (popupId, { signal } = {}) => call(API.ENTRY_START, {
  method: 'POST',
  path: `/popups/${segment(popupId)}/entry/start`,
  auth: true,
  entryToken: true,
  signal,
});

/**
 * API-11 시간대와 남은 자리. 모든 시간대가 마감이면 409 POPUP_SOLD_OUT. data TimeSlotListData
 * @param {string} popupId
 * @param {CallOptions} [options]
 */
export const getTimeSlots = (popupId, { signal } = {}) => call(API.TIME_SLOTS, {
  path: `/popups/${segment(popupId)}/time-slots`,
  auth: true,
  entryToken: true,
  signal,
});

/**
 * API-12 예약. 키는 예약 버튼을 누를 때 만들어 넘긴다. 같은 제출의 재시도는 같은 키와 같은 slotId.
 * 성공 201 또는 200 RESERVATION_CONFIRMED, data ReservationResultData
 * @param {string} popupId
 * @param {{ slotId: string, idempotencyKey: string }} params
 * @param {CallOptions} [options]
 */
export const reserve = (popupId, { slotId, idempotencyKey }, { signal } = {}) => call(API.RESERVE, {
  method: 'POST',
  path: `/popups/${segment(popupId)}/reservations`,
  body: { slotId },
  auth: true,
  entryToken: true,
  idempotencyKey,
  signal,
});

/**
 * API-13 예약 상세. data ReservationDetail
 * @param {string} reservationId
 * @param {CallOptions} [options]
 */
export const getReservation = (reservationId, { signal } = {}) => call(API.RESERVATION_DETAIL, {
  path: `/reservations/${segment(reservationId)}`,
  auth: true,
  signal,
});

/**
 * API-14 내 예약 목록. data Page (items: ReservationDetail[])
 * @param {{ page?: number, size?: number }} [params]
 * @param {CallOptions} [options]
 */
export const getMyReservations = ({ page = 0, size } = {}, { signal } = {}) => call(
  API.MY_RESERVATIONS,
  {
    path: '/members/me/reservations',
    query: size === undefined ? { page } : { page, size },
    auth: true,
    signal,
  },
);

// ---------------------------------------------------------------------------
// 팝업 관리

/**
 * API-15 팝업 등록. 키는 등록 버튼을 누를 때 만들어 넘긴다. 입력을 고치기 전까지 같은 키.
 * 성공 201 또는 200 POPUP_CREATED, data { popupId, createdAt }
 * @param {HostPopupBody} body
 * @param {{ idempotencyKey: string }} params
 * @param {CallOptions} [options]
 */
export const createHostPopup = (body, { idempotencyKey }, { signal } = {}) => call(
  API.HOST_POPUP_CREATE,
  {
    method: 'POST',
    path: '/host/popups',
    body,
    auth: true,
    idempotencyKey,
    signal,
  },
);

/**
 * API-16 관리하는 팝업 목록. data Page (items: PopupSummary + createdAt)
 * @param {{ page?: number, size?: number }} [params]
 * @param {CallOptions} [options]
 */
export const getHostPopups = ({ page = 0, size } = {}, { signal } = {}) => call(
  API.HOST_POPUP_LIST,
  {
    path: '/host/popups',
    query: size === undefined ? { page } : { page, size },
    auth: true,
    signal,
  },
);

/**
 * API-17 관리하는 팝업 상세. data PopupDetail (+ createdAt, timeSlots[].capacity)
 * @param {string} popupId
 * @param {CallOptions} [options]
 */
export const getHostPopup = (popupId, { signal } = {}) => call(API.HOST_POPUP_DETAIL, {
  path: `/host/popups/${segment(popupId)}`,
  auth: true,
  signal,
});

// ---------------------------------------------------------------------------
// 화면 오류 로그

/**
 * API-18 화면 오류 로그. 헤더 없음. 실패해도 다시 보내지 않는다. 화면을 떠나도 보낸다.
 * @param {ClientErrorBody} body
 */
export const reportClientError = (body) => call(API.CLIENT_ERROR, {
  method: 'POST',
  path: '/client-errors',
  body,
  keepalive: true,
});
