import { HttpResponse, delay, http } from 'msw';
import {
  ADMIN_LOGIN_BODY,
  BUSY_HTML,
  FIXTURE_POPUP_ID,
  MY_STATUS_BODIES,
  POPUP_DETAILS,
  POPUP_SUMMARIES,
  errorBody,
  pageOf,
} from './fixtures/responses.js';
import {
  AI_OUTCOME,
  resetAdminModel,
  setFirstAiOutcome,
} from './adminReportModel.js';
import {
  API_BASE,
  createHostPopupFromRequest,
  createReportFromRequest,
  mockNowMs,
  mockServerTime,
  replyPage,
  replyPopupDetail,
  replyPopupPage,
  replyServerTime,
  reserveFromRequest,
  withServerTime,
} from './handlers.js';
import { resetHostModel } from './hostModel.js';
import {
  resetQueueModel,
  seedEntry,
  seedMissedTicket,
  setEntryLimitMs,
} from './queueModel.js';
import { closeSlot } from './reservationModel.js';

// 실패를 일부러 만드는 시나리오 (docs/04-resilience.md 14절, 06-open-questions D-7).
// 주소에 ?mock=이름을 붙여 고른다. 고른 시나리오는 탭을 닫을 때까지 유지되고, ?mock=off로 끈다.
// 시나리오 핸들러는 기본 핸들러보다 먼저 답한다. 실제 서버로 옮긴 API에도 답한다.
// 시나리오가 답하지 않은 요청은 기본 핸들러(움직이는 대기열 등)가 답한다.

const STORAGE_KEY = 'popeye.mock';
const EVERY_API = `${API_BASE}/*`;
const SIGNUP_URL = `${API_BASE}/auth/signup`;
const LOGIN_URL = `${API_BASE}/auth/login`;
const SERVER_TIME_URL = `${API_BASE}/server-time`;
const POPUPS_URL = `${API_BASE}/popups`;
const POPUP_URL = `${API_BASE}/popups/:popupId`;
const MY_STATUS_URL = `${API_BASE}/popups/:popupId/me`;
const TICKETS_URL = `${API_BASE}/popups/:popupId/queue/tickets`;
const QUEUE_STATUS_URL = `${API_BASE}/popups/:popupId/queue/status`;
const ENTRY_URL = `${API_BASE}/popups/:popupId/entry`;
const ENTRY_START_URL = `${API_BASE}/popups/:popupId/entry/start`;
const TIME_SLOTS_URL = `${API_BASE}/popups/:popupId/time-slots`;
const RESERVATIONS_URL = `${API_BASE}/popups/:popupId/reservations`;
const RESERVATION_URL = `${API_BASE}/reservations/:reservationId`;
const MY_RESERVATIONS_URL = `${API_BASE}/members/me/reservations`;
const HOST_POPUPS_URL = `${API_BASE}/host/popups`;
const HOST_POPUP_URL = `${API_BASE}/host/popups/:popupId`;
const ADMIN_REPORTS_URL = `${API_BASE}/admin/reports`;
const ADMIN_ANY_URL = `${API_BASE}/admin/*`;

const MANY_POPUPS_COUNT = 45;
const OPENING_SOON_MS = 30 * 1000;
const CLOCK_AHEAD_MS = 3 * 60 * 1000;
const TICKET_DOWN_MS = 40 * 1000;
const FLAKY_EVERY = 5;
const STATUS_DOWN_MS = 40 * 1000;
const SLOTS_DOWN_MS = 40 * 1000;
const RESERVE_DOWN_MS = 40 * 1000;
const SHORT_ENTRY_LIMIT_MS = 10 * 1000;
const MANY_RESERVATIONS_COUNT = 45;
const MINUTE_MS = 60 * 1000;
// turn-missed와 예약 시나리오의 팝업. 예약 중인 팝업이라 상세에서 바로 줄을 설 수 있다
const OPEN_POPUP_ID = '502';

/** 앞단이 정상 응답을 받지 못했을 때의 HTML 본문 */
const BAD_GATEWAY_HTML = '<html><head><title>502 Bad Gateway</title></head>'
  + '<body><h1>502 Bad Gateway</h1></body></html>';

const busyHtml = () => new HttpResponse(BUSY_HTML, {
  status: 503,
  headers: { 'Content-Type': 'text/html' },
});

/**
 * 처음 times번은 fail로 답하고, 그 뒤로는 답하지 않는다 (다음 핸들러가 답한다).
 * 횟수는 페이지를 새로 열 때까지 유지된다. fail은 MSW가 넘기는 요청 정보를 그대로 받는다.
 * @param {number} times
 * @param {(info: { params: Record<string, string>, request: Request }) =>
 *   Response | Promise<Response>} fail
 */
const failTimes = (times, fail) => {
  const state = { count: 0 };
  return (info) => {
    if (state.count >= times) return undefined;
    state.count += 1;
    return fail(info);
  };
};

// many-popups: 예시 5개를 돌려 가며 팝업 45개를 만든다. popupId는 6001부터
const manyPopups = () => {
  const summaries = [...Array(MANY_POPUPS_COUNT).keys()].map((index) => {
    const base = POPUP_SUMMARIES[index % POPUP_SUMMARIES.length];
    return { ...base, popupId: String(6001 + index), name: `${base.name} ${index + 1}` };
  });
  const details = Object.fromEntries(summaries.map((summary, index) => {
    const base = POPUP_SUMMARIES[index % POPUP_SUMMARIES.length];
    return [summary.popupId, { ...POPUP_DETAILS[base.popupId], ...summary }];
  }));
  return { summaries, details };
};

// opening-soon: 팝업 501의 오픈 시각을 첫 요청 때 "서버 시각으로 30초 뒤"로 정하고, 페이지를 새로 열 때까지 둔다
const openingSoon = () => {
  const state = { opensAt: null };
  const opensAt = () => {
    if (!state.opensAt) state.opensAt = mockServerTime(OPENING_SOON_MS);
    return state.opensAt;
  };
  const withOpensAt = (popup) => (popup.popupId === FIXTURE_POPUP_ID
    ? { ...popup, bookingOpensAt: opensAt(), status: 'UPCOMING' }
    : popup);
  return {
    list: ({ request }) => replyPopupPage(POPUP_SUMMARIES.map(withOpensAt), request),
    detail: ({ params }) => {
      if (params.popupId !== FIXTURE_POPUP_ID) return undefined;
      return replyPopupDetail(params.popupId, {
        [FIXTURE_POPUP_ID]: withOpensAt(POPUP_DETAILS[FIXTURE_POPUP_ID]),
      });
    },
  };
};

// many-reservations: 팝업 예시의 시간대를 돌려 가며 예약 45건을 만든다. 최근 것이 먼저다
const manyReservations = () => {
  const choices = Object.values(POPUP_DETAILS).flatMap((popup) => popup.timeSlots.map(
    (timeSlot) => ({ popup, timeSlot }),
  ));
  return [...Array(MANY_RESERVATIONS_COUNT).keys()].map((index) => {
    const { popup, timeSlot } = choices[index % choices.length];
    const reservationId = String(30000 + MANY_RESERVATIONS_COUNT - index);
    return {
      reservationId,
      reservationNumber: `PE-MOCK-${reservationId}`,
      popup: {
        popupId: popup.popupId,
        name: popup.name,
        location: popup.location,
        maxCompanions: popup.maxCompanions,
      },
      timeSlot: {
        slotId: timeSlot.slotId,
        startsAt: timeSlot.startsAt,
        endsAt: timeSlot.endsAt,
      },
      createdAt: mockServerTime(-index * MINUTE_MS),
    };
  });
};

const MANY = manyPopups();
const MANY_RESERVATIONS = manyReservations();
const OPENING_SOON = openingSoon();

const badGatewayHtml = () => new HttpResponse(BAD_GATEWAY_HTML, {
  status: 502,
  headers: { 'Content-Type': 'text/html' },
});

const failJson = (status, code, message) => () => HttpResponse.json(
  errorBody(code, { message }),
  { status },
);

/**
 * 처음 요청한 때부터 ms 동안 fail로 답하고, 그 뒤로는 답하지 않는다.
 * @param {number} ms
 * @param {() => Response | Promise<Response>} fail
 */
const failFor = (ms, fail) => {
  const state = { firstAt: null };
  return () => {
    state.firstAt ??= Date.now();
    return Date.now() - state.firstAt < ms ? fail() : undefined;
  };
};

/**
 * n번째 요청마다 fail로 답한다.
 * @param {number} n
 * @param {() => Response | Promise<Response>} fail
 */
const failEvery = (n, fail) => {
  const state = { count: 0 };
  return () => {
    state.count += 1;
    return state.count % n === 0 ? fail() : undefined;
  };
};

// entry-expired: 다시 줄 서기(requeueFromTicketId)를 받은 뒤로는 움직이는 대기열이 답한다
const entryExpired = () => {
  const state = { requeued: false };
  return {
    myStatus: () => (state.requeued
      ? undefined
      : HttpResponse.json(withServerTime(MY_STATUS_BODIES.ENTRY_EXPIRED))),
    ticket: async ({ request }) => {
      const body = await request.clone().json().catch(() => ({}));
      if (body.requeueFromTicketId) {
        state.requeued = true;
        return undefined;
      }
      return failJson(403, 'ENTRY_EXPIRED', '예약 시간이 끝났어요.')();
    },
  };
};

const ENTRY_EXPIRED = entryExpired();

// already-reserved: 줄 서기(API-07)를 누르기 전에는 번호표가 없다가, 누르면 이미 예약한 상태가 된다.
// 상세에 들어올 때의 API-06에서 예약을 먼저 알면 API-07의 409를 확인할 수 없어서다
const alreadyReserved = () => {
  const state = { tried: false };
  return {
    myStatus: () => HttpResponse.json(withServerTime(
      state.tried ? MY_STATUS_BODIES.RESERVATION_CONFIRMED : MY_STATUS_BODIES.NOT_QUEUED,
    )),
    ticket: () => {
      state.tried = true;
      return failJson(409, 'ALREADY_RESERVED', '이미 예약했어요.')();
    },
  };
};

const ALREADY_RESERVED = alreadyReserved();

/** 예약 시나리오는 팝업 502에 방금 입장한 상태로 시작한다 */
const seedOpenEntry = () => seedEntry(OPEN_POPUP_ID, mockNowMs());

/** 응답하지 않는다. 요청 시간 제한(REQUEST_TIMEOUT_MS)에 걸린다 */
const hang = async () => {
  await delay('infinite');
};

// slot-just-closed: 고른 시간대를 다른 회원이 막 예약한 것처럼 0으로 만들고 409를 준다
const closeChosenSlot = async ({ params, request }) => {
  const { slotId } = await request.clone().json().catch(() => ({}));
  if (typeof slotId === 'string') closeSlot(params.popupId, slotId, mockNowMs());
  return failJson(409, 'SLOT_SOLD_OUT', '방금 마감된 시간대예요.')();
};

// reserve-timeout-saved, reserve-in-progress: 서버는 예약을 저장했지만 응답이 다르다
const saveThen = (respond) => async ({ params, request }) => {
  await reserveFromRequest(params.popupId, request.clone());
  return respond();
};

// host-create-timeout, host-create-in-progress: 서버는 팝업을 저장했지만 응답이 다르다
const saveHostThen = (respond) => async ({ request }) => {
  await createHostPopupFromRequest(request.clone());
  return respond();
};

// admin-create-timeout: 서버는 리포트를 만들었지만 응답이 없다
const saveReportThen = (respond) => async ({ request }) => {
  await createReportFromRequest(request.clone());
  return respond();
};

// 관리자 시나리오는 모두 MSW 로그인이 관리자 계정을 준다 (FN-14)
const adminLogin = http.post(LOGIN_URL, () => HttpResponse.json(ADMIN_LOGIN_BODY));

/**
 * @typedef {Object} Scenario
 * @property {string} description
 * @property {import('msw').RequestHandler[]} handlers
 * @property {number} [serverOffsetMs] 가짜 서버 시계를 기기보다 이만큼 앞당긴다
 * @property {() => void} [setup] 고를 때 한 번 부른다 (가짜 대기열 준비)
 */

/** @type {Record<string, Scenario>} */
export const SCENARIOS = {
  busy: {
    description: '모든 API가 503 (HTML 본문, Retry-After 없음)',
    handlers: [http.all(EVERY_API, busyHtml)],
  },
  timeout: {
    description: '모든 API가 응답하지 않음 (요청 시간 제한에 걸림)',
    handlers: [
      http.all(EVERY_API, async () => {
        await delay('infinite');
      }),
    ],
  },
  'network-down': {
    description: '모든 API가 전송 단계에서 실패',
    handlers: [http.all(EVERY_API, () => HttpResponse.error())],
  },
  'server-time-ahead': {
    description: '서버 시각이 기기보다 3분 빠름',
    handlers: [http.get(SERVER_TIME_URL, replyServerTime)],
    serverOffsetMs: CLOCK_AHEAD_MS,
  },

  // 회원 (2단계)
  'login-failed': {
    description: '로그인(API-02)이 401 LOGIN_FAILED',
    handlers: [
      http.post(LOGIN_URL, () => HttpResponse.json(
        errorBody('LOGIN_FAILED', { message: '이메일 또는 비밀번호가 맞지 않아요.' }),
        { status: 401 },
      )),
    ],
  },
  'login-busy': {
    description: '로그인(API-02)이 503(HTML)을 세 번 준 뒤 성공',
    handlers: [http.post(LOGIN_URL, failTimes(3, busyHtml))],
  },
  'signup-invalid': {
    description: '회원가입(API-01)이 400 VALIDATION_FAILED (이메일, 전화번호)',
    handlers: [
      http.post(SIGNUP_URL, () => HttpResponse.json(
        errorBody('VALIDATION_FAILED', {
          message: '입력한 내용을 확인해 주세요.',
          fieldErrors: [
            { field: 'email', reason: '이메일 형식이 아니에요.' },
            { field: 'phone', reason: '숫자 10~11자리여야 해요.' },
          ],
        }),
        { status: 400 },
      )),
    ],
  },
  'email-duplicated': {
    description: '회원가입(API-01)이 409 EMAIL_DUPLICATED',
    handlers: [
      http.post(SIGNUP_URL, () => HttpResponse.json(
        errorBody('EMAIL_DUPLICATED', { message: '이미 가입된 이메일이에요.' }),
        { status: 409 },
      )),
    ],
  },
  'signup-uncertain': {
    description: '회원가입(API-01) 첫 요청은 응답 없음(시간 초과), 그다음은 409 EMAIL_DUPLICATED',
    handlers: [
      http.post(SIGNUP_URL, failTimes(1, async () => {
        await delay('infinite');
      })),
      http.post(SIGNUP_URL, () => HttpResponse.json(
        errorBody('EMAIL_DUPLICATED', { message: '이미 가입된 이메일이에요.' }),
        { status: 409 },
      )),
    ],
  },
  unauthorized: {
    description: 'Authorization이 붙은 요청은 모두 401 UNAUTHORIZED (로그인 만료)',
    handlers: [
      http.all(EVERY_API, ({ request }) => {
        if (!request.headers.has('Authorization')) return undefined;
        return HttpResponse.json(
          errorBody('UNAUTHORIZED', { message: '다시 로그인해 주세요.' }),
          { status: 401 },
        );
      }),
    ],
  },

  // 둘러보기 (3단계)
  'list-empty': {
    description: '팝업 목록(API-03)이 빈 목록',
    handlers: [
      http.get(POPUPS_URL, () => HttpResponse.json({ code: 'POPUP_LIST', data: pageOf([]) })),
    ],
  },
  'many-popups': {
    description: `팝업 목록(API-03)에 팝업 ${MANY_POPUPS_COUNT}개 (20개씩 나눠 줌)`,
    handlers: [
      http.get(POPUPS_URL, ({ request }) => replyPopupPage(MANY.summaries, request)),
      // 여기서 만든 팝업만 답하고, 나머지는 기본 핸들러가 답한다
      http.get(POPUP_URL, ({ params }) => (MANY.details[params.popupId]
        ? replyPopupDetail(params.popupId, MANY.details)
        : undefined)),
    ],
  },
  'opening-soon': {
    description: '서버 시각이 기기보다 3분 빠르고, 팝업 501이 서버 시각으로 30초 뒤 열림',
    handlers: [
      http.get(SERVER_TIME_URL, replyServerTime),
      http.get(POPUPS_URL, OPENING_SOON.list),
      http.get(POPUP_URL, OPENING_SOON.detail),
    ],
    serverOffsetMs: CLOCK_AHEAD_MS,
  },
  'my-reserved': {
    description: '내 상태(API-06)가 RESERVATION_CONFIRMED (이미 예약함)',
    handlers: [
      http.get(MY_STATUS_URL, () => HttpResponse.json(
        withServerTime(MY_STATUS_BODIES.RESERVATION_CONFIRMED),
      )),
    ],
  },

  // 줄 서기와 대기 (4단계). 정상 흐름은 시나리오 없이 움직이는 대기열이다
  'ticket-busy': {
    description: '번호표 발급(API-07)이 503(HTML)을 세 번 준 뒤 정상',
    handlers: [http.post(TICKETS_URL, failTimes(3, busyHtml))],
  },
  'ticket-down': {
    description: '번호표 발급(API-07)이 첫 요청부터 40초 동안 503(HTML)',
    handlers: [http.post(TICKETS_URL, failFor(TICKET_DOWN_MS, busyHtml))],
  },
  'ticket-timeout': {
    description: '번호표 발급(API-07) 첫 요청이 응답 없음(시간 초과), 그다음은 정상',
    handlers: [
      http.post(TICKETS_URL, failTimes(1, async () => {
        await delay('infinite');
      })),
    ],
  },
  'status-flaky': {
    description: `현재 입장 번호(API-08)가 ${FLAKY_EVERY}번에 한 번 502(HTML)`,
    handlers: [http.get(QUEUE_STATUS_URL, failEvery(FLAKY_EVERY, badGatewayHtml))],
  },
  'status-down': {
    description: '현재 입장 번호(API-08)가 첫 요청부터 40초 동안 502(HTML). 대기 중 FN-11 안내 확인',
    handlers: [http.get(QUEUE_STATUS_URL, failFor(STATUS_DOWN_MS, badGatewayHtml))],
  },
  'not-your-turn': {
    description: '입장(API-09) 첫 요청이 403 NOT_YOUR_TURN, 그다음은 정상',
    handlers: [
      http.post(ENTRY_URL, failTimes(1, failJson(403, 'NOT_YOUR_TURN', '아직 차례가 아니에요.'))),
    ],
  },
  'entry-busy': {
    description: '입장(API-09)이 503(HTML)을 두 번 준 뒤 정상',
    handlers: [http.post(ENTRY_URL, failTimes(2, busyHtml))],
  },
  'turn-missed': {
    description: `팝업 ${OPEN_POPUP_ID}에 차례가 온 지 3분이 넘은 번호표가 있음 (다시 줄 서기 확인)`,
    handlers: [],
    setup: () => seedMissedTicket(OPEN_POPUP_ID, mockNowMs()),
  },
  'already-reserved': {
    description: '번호표 발급(API-07)이 409 ALREADY_RESERVED. 내 상태(API-06)는 그 뒤로 RESERVATION_CONFIRMED',
    handlers: [
      http.post(TICKETS_URL, ALREADY_RESERVED.ticket),
      http.get(MY_STATUS_URL, ALREADY_RESERVED.myStatus),
    ],
  },
  'already-entered': {
    description: '번호표 발급(API-07)이 409 ALREADY_ENTERED, 내 상태(API-06)가 ENTRY_GRANTED',
    handlers: [
      http.post(TICKETS_URL, failJson(409, 'ALREADY_ENTERED', '이미 입장했어요.')),
      http.get(MY_STATUS_URL, () => HttpResponse.json(
        withServerTime(MY_STATUS_BODIES.ENTRY_GRANTED),
      )),
    ],
  },
  'queue-not-open': {
    description: '번호표 발급(API-07)이 403 QUEUE_NOT_OPEN',
    handlers: [http.post(TICKETS_URL, failJson(403, 'QUEUE_NOT_OPEN', '아직 열리지 않았어요.'))],
  },
  'entry-expired': {
    description: '내 상태(API-06)가 ENTRY_EXPIRED, 다시 줄 서기가 아닌 API-07은 403 ENTRY_EXPIRED',
    handlers: [
      http.get(MY_STATUS_URL, ENTRY_EXPIRED.myStatus),
      http.post(TICKETS_URL, ENTRY_EXPIRED.ticket),
    ],
  },

  // 예약 (5단계). 모두 팝업 502에 방금 입장한 상태로 시작한다 (/popups/502/reserve)
  entered: {
    description: `팝업 ${OPEN_POPUP_ID}에 방금 입장한 상태로 시작`,
    handlers: [],
    setup: seedOpenEntry,
  },
  'slots-sold-out': {
    description: '시간대(API-11)가 409 POPUP_SOLD_OUT (모든 시간대 마감)',
    handlers: [
      http.get(TIME_SLOTS_URL, failJson(409, 'POPUP_SOLD_OUT', '모든 시간대가 마감됐어요.')),
    ],
    setup: seedOpenEntry,
  },
  'slot-just-closed': {
    description: '예약(API-12) 첫 요청에 고른 시간대가 0이 되고 409 SLOT_SOLD_OUT',
    handlers: [http.post(RESERVATIONS_URL, failTimes(1, closeChosenSlot))],
    setup: seedOpenEntry,
  },
  'reserve-timeout-saved': {
    description: '예약(API-12) 첫 요청은 서버가 저장한 뒤 응답 없음(시간 초과)',
    handlers: [http.post(RESERVATIONS_URL, failTimes(1, saveThen(hang)))],
    setup: seedOpenEntry,
  },
  'reserve-timeout-lost': {
    description: '예약(API-12) 첫 요청은 저장하지 않고 응답 없음(시간 초과), 그다음은 정상',
    handlers: [http.post(RESERVATIONS_URL, failTimes(1, hang))],
    setup: seedOpenEntry,
  },
  'reserve-busy': {
    description: '예약(API-12)이 503(HTML)을 두 번 준 뒤 정상',
    handlers: [http.post(RESERVATIONS_URL, failTimes(2, busyHtml))],
    setup: seedOpenEntry,
  },
  'reserve-in-progress': {
    description: '예약(API-12) 첫 요청은 서버가 저장하고 409 REQUEST_IN_PROGRESS',
    handlers: [
      http.post(RESERVATIONS_URL, failTimes(1, saveThen(
        failJson(409, 'REQUEST_IN_PROGRESS', '예약을 처리하고 있어요.'),
      ))),
    ],
    setup: seedOpenEntry,
  },
  'entry-not-started': {
    description: '예약(API-12) 첫 요청이 409 ENTRY_NOT_STARTED',
    handlers: [
      http.post(RESERVATIONS_URL, failTimes(1, failJson(
        409,
        'ENTRY_NOT_STARTED',
        '예약 제한 시간이 아직 시작되지 않았어요.',
      ))),
    ],
    setup: seedOpenEntry,
  },
  'entry-start-busy': {
    description: '예약 제한 시간 시작(API-10)이 503(HTML)을 두 번 준 뒤 정상',
    handlers: [http.post(ENTRY_START_URL, failTimes(2, busyHtml))],
    setup: seedOpenEntry,
  },
  'slots-down': {
    description: '시간대(API-11)가 첫 요청부터 40초 동안 503(HTML)',
    handlers: [http.get(TIME_SLOTS_URL, failFor(SLOTS_DOWN_MS, busyHtml))],
    setup: seedOpenEntry,
  },
  'reserve-down': {
    description: '예약(API-12)이 첫 요청부터 40초 동안 응답 없음(저장하지 않음), 그 뒤 정상. '
      + '예약 버튼을 누른 뒤 FN-11 안내 확인',
    handlers: [http.post(RESERVATIONS_URL, failFor(RESERVE_DOWN_MS, hang))],
    setup: seedOpenEntry,
  },
  'reserve-expires': {
    description: '예약 제한 시간이 10초 (시간 만료 안내)',
    handlers: [],
    setup: () => {
      setEntryLimitMs(SHORT_ENTRY_LIMIT_MS);
      seedOpenEntry();
    },
  },

  // 예약 완료와 마이페이지 (6단계). 실패는 busy, timeout, network-down으로 본다
  'reservation-not-found': {
    description: '예약 상세(API-13)가 404 RESERVATION_NOT_FOUND (다른 회원의 예약)',
    handlers: [
      http.get(RESERVATION_URL, failJson(404, 'RESERVATION_NOT_FOUND', '찾을 수 없는 예약이에요.')),
    ],
  },
  'many-reservations': {
    description: `내 예약 목록(API-14)에 예약 ${MANY_RESERVATIONS_COUNT}건 (20개씩 나눠 줌)`,
    handlers: [
      http.get(MY_RESERVATIONS_URL, ({ request }) => replyPage(
        'MY_RESERVATION_LIST',
        MANY_RESERVATIONS,
        request,
      )),
    ],
  },

  // 팝업 관리 (8단계). 목록과 상세의 실패는 busy, timeout, network-down으로 본다
  'host-empty': {
    description: '관리하는 팝업 목록(API-16)이 빈 목록',
    handlers: [
      http.get(HOST_POPUPS_URL, () => HttpResponse.json({
        code: 'HOST_POPUP_LIST',
        data: pageOf([]),
      })),
    ],
  },
  'host-popup-not-found': {
    description: '관리하는 팝업 상세(API-17)가 404 POPUP_NOT_FOUND (다른 회원의 팝업)',
    handlers: [
      http.get(HOST_POPUP_URL, failJson(404, 'POPUP_NOT_FOUND', '찾을 수 없는 팝업이에요.')),
    ],
  },
  'host-create-invalid': {
    description: '팝업 등록(API-15)이 400 VALIDATION_FAILED (operationEndDate, timeSlots[0].endsAt)',
    handlers: [
      http.post(HOST_POPUPS_URL, () => HttpResponse.json(
        errorBody('VALIDATION_FAILED', {
          message: '입력한 내용을 확인해 주세요.',
          fieldErrors: [
            { field: 'operationEndDate', reason: '종료일은 시작일과 같거나 늦어야 해요.' },
            { field: 'timeSlots[0].endsAt', reason: '종료 시각은 시작 시각보다 늦어야 해요.' },
          ],
        }),
        { status: 400 },
      )),
    ],
  },
  'host-create-busy': {
    description: '팝업 등록(API-15)이 503(HTML)을 두 번 준 뒤 정상',
    handlers: [http.post(HOST_POPUPS_URL, failTimes(2, busyHtml))],
  },
  'host-create-timeout': {
    description: '팝업 등록(API-15) 첫 요청은 서버가 저장한 뒤 응답 없음(시간 초과), 그다음은 정상',
    handlers: [http.post(HOST_POPUPS_URL, failTimes(1, saveHostThen(hang)))],
  },
  'host-create-in-progress': {
    description: '팝업 등록(API-15) 첫 요청은 서버가 저장하고 409 REQUEST_IN_PROGRESS',
    handlers: [
      http.post(HOST_POPUPS_URL, failTimes(1, saveHostThen(
        failJson(409, 'REQUEST_IN_PROGRESS', '등록을 처리하고 있어요.'),
      ))),
    ],
  },

  // 관리자 리포트 (10단계). 모두 관리자로 로그인한다. 목록과 상세의 조회 실패는 busy, timeout,
  // network-down으로 본다 (그 시나리오는 일반 회원 로그인이므로 관리자로 로그인한 뒤 고른다)
  admin: {
    description: '로그인(API-02)이 관리자 계정. 리포트를 만들면 5초 뒤 AI 해석이 끝남',
    handlers: [adminLogin],
  },
  'admin-empty': {
    description: '관리자 리포트 목록(ADMIN-01)이 빈 목록',
    handlers: [
      adminLogin,
      http.get(ADMIN_REPORTS_URL, () => HttpResponse.json({
        code: 'ADMIN_REPORT_LIST',
        data: pageOf([]),
      })),
    ],
  },
  'admin-no-metrics': {
    description: '리포트 만들기(ADMIN-02)가 422 REPORT_NO_METRICS (그 구간에 지표가 없음)',
    handlers: [
      adminLogin,
      http.post(ADMIN_REPORTS_URL, failJson(422, 'REPORT_NO_METRICS', '이 구간에는 기록이 없어요.')),
    ],
  },
  'admin-metrics-down': {
    description: '리포트 만들기(ADMIN-02) 첫 요청이 502 METRICS_UNAVAILABLE (모니터링이 응답하지 않음), '
      + '그다음은 정상',
    handlers: [
      adminLogin,
      http.post(ADMIN_REPORTS_URL, failTimes(1, failJson(
        502,
        'METRICS_UNAVAILABLE',
        '지표를 불러오지 못했어요.',
      ))),
    ],
  },
  'admin-create-busy': {
    description: '리포트 만들기(ADMIN-02)가 503(HTML)을 두 번 준 뒤 정상',
    handlers: [adminLogin, http.post(ADMIN_REPORTS_URL, failTimes(2, busyHtml))],
  },
  'admin-create-timeout': {
    description: '리포트 만들기(ADMIN-02) 첫 요청은 서버가 만든 뒤 응답 없음(시간 초과), 그다음은 정상',
    handlers: [adminLogin, http.post(ADMIN_REPORTS_URL, failTimes(1, saveReportThen(hang)))],
  },
  'admin-ai-failed': {
    description: '새로 만든 리포트의 첫 AI 해석이 FAILED, 다시 받으면 COMPLETED',
    handlers: [adminLogin],
    setup: () => setFirstAiOutcome(AI_OUTCOME.FAILED),
  },
  'admin-ai-invalid': {
    description: '새로 만든 리포트의 첫 AI 해석이 COMPLETED인데 답의 형식이 틀림, 다시 받으면 정상',
    handlers: [adminLogin],
    setup: () => setFirstAiOutcome(AI_OUTCOME.INVALID),
  },
  'admin-ai-mismatch': {
    description: '새로 만든 리포트의 첫 AI 해석이 표에 없는 숫자를 근거로 듦 (evidenceMismatch), '
      + '다시 받으면 정상',
    handlers: [adminLogin],
    setup: () => setFirstAiOutcome(AI_OUTCOME.MISMATCH),
  },
  'admin-forbidden': {
    description: '로그인은 관리자 계정인데 관리자 API(ADMIN-01~04)가 모두 403 FORBIDDEN',
    handlers: [
      adminLogin,
      http.all(ADMIN_ANY_URL, failJson(403, 'FORBIDDEN', '접근 권한이 없어요.')),
    ],
  },
};

/**
 * 주소의 ?mock=이름을 읽어 고른 시나리오를 돌려준다. 없으면 null.
 * @param {string} [search]
 * @returns {(Scenario & { name: string }) | null}
 */
export const selectScenario = (search = window.location.search) => {
  const requested = new URLSearchParams(search).get('mock');
  if (requested === 'off') {
    sessionStorage.removeItem(STORAGE_KEY);
    resetQueueModel();
    resetHostModel();
    resetAdminModel();
  }
  if (requested && requested !== 'off') sessionStorage.setItem(STORAGE_KEY, requested);

  const name = sessionStorage.getItem(STORAGE_KEY);
  if (!name) return null;
  if (!SCENARIOS[name]) {
    console.warn(`[MSW] 없는 시나리오: ${name}. 고를 수 있는 것: ${Object.keys(SCENARIOS).join(', ')}`);
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }
  return { name, ...SCENARIOS[name] };
};
