// 응답 예시는 여기에 한 벌만 둔다. MSW 핸들러와 테스트가 같이 쓴다 (CLAUDE.md).
// 값은 docs/03-api.md 6절의 예시를 옮겼다. 숫자, 날짜, 문자열은 가짜 데이터다.
// 응답 모양이 바뀌면 이 파일, shared/api/endpoints.js의 typedef, 03-api.md를 함께 고친다.

export const FIXTURE_POPUP_ID = '501';
export const FIXTURE_RESERVATION_ID = '10001';

const TICKET = {
  ticketId: 'ticket-9001',
  number: 3120,
  issuedAt: '2026-12-20T14:00:01+09:00',
  calledAt: null,
  entryDeadlineAt: null,
};

const CALLED_TICKET = {
  ...TICKET,
  calledAt: '2026-12-20T14:00:15+09:00',
  entryDeadlineAt: '2026-12-20T14:03:15+09:00',
};

// API-09의 data. 제한 시간이 시작되기 전이다
const ENTRY = {
  popupId: FIXTURE_POPUP_ID,
  entryId: 'entry-8001',
  ticketId: TICKET.ticketId,
  entryToken: 'mock-entry-token',
  enteredAt: '2026-12-20T14:00:20+09:00',
  autoStartsAt: '2026-12-20T14:01:20+09:00',
  startedAt: null,
  expiresAt: null,
  remainingSeconds: null,
  serverTime: '2026-12-20T14:00:20+09:00',
};

const STARTED_ENTRY = {
  ...ENTRY,
  startedAt: '2026-12-20T14:00:25+09:00',
  expiresAt: '2026-12-20T14:05:25+09:00',
  remainingSeconds: 300,
};

const TIME_SLOT = {
  slotId: '701',
  startsAt: '2026-12-21T13:00:00+09:00',
  endsAt: '2026-12-21T14:00:00+09:00',
};

const POPUP_SUMMARY = {
  popupId: FIXTURE_POPUP_ID,
  name: 'POP-EYE 체험 팝업',
  location: '서울 성동구',
  operationStartDate: '2026-12-21',
  operationEndDate: '2026-12-23',
  bookingOpensAt: '2026-12-20T14:00:00+09:00',
  status: 'UPCOMING',
};

const POPUP_DETAIL = {
  ...POPUP_SUMMARY,
  description: '팝업 소개',
  maxCompanions: 1,
  timeSlots: [TIME_SLOT],
};

const RESERVATION_DETAIL = {
  reservationId: FIXTURE_RESERVATION_ID,
  reservationNumber: 'PE-EXAMPLE-10001',
  popup: {
    popupId: FIXTURE_POPUP_ID,
    name: POPUP_SUMMARY.name,
    location: POPUP_SUMMARY.location,
    maxCompanions: 1,
  },
  timeSlot: TIME_SLOT,
  createdAt: '2026-12-20T14:00:40+09:00',
};

const pageOf = (items) => ({
  items,
  page: 0,
  size: 20,
  totalElements: items.length,
  totalPages: items.length > 0 ? 1 : 0,
  hasNext: false,
});

const myStatusBody = (code, { ticket = null, entry = null, reservationId = null } = {}) => ({
  code,
  data: {
    popupId: FIXTURE_POPUP_ID,
    ticket,
    entry,
    reservationId,
    serverTime: '2026-12-20T14:00:10+09:00',
  },
});

/**
 * API-06(이 팝업에서 내 상태)의 상태 7개 예시. 키는 응답의 code다.
 */
export const MY_STATUS_BODIES = {
  NOT_QUEUED: myStatusBody('NOT_QUEUED'),
  QUEUE_WAITING: myStatusBody('QUEUE_WAITING', { ticket: TICKET }),
  QUEUE_READY: myStatusBody('QUEUE_READY', { ticket: CALLED_TICKET }),
  TURN_MISSED: myStatusBody('TURN_MISSED', { ticket: CALLED_TICKET }),
  ENTRY_GRANTED: myStatusBody('ENTRY_GRANTED', { ticket: CALLED_TICKET, entry: STARTED_ENTRY }),
  ENTRY_EXPIRED: myStatusBody('ENTRY_EXPIRED', { ticket: CALLED_TICKET, entry: STARTED_ENTRY }),
  RESERVATION_CONFIRMED: myStatusBody('RESERVATION_CONFIRMED', {
    ticket: CALLED_TICKET,
    entry: STARTED_ENTRY,
    reservationId: FIXTURE_RESERVATION_ID,
  }),
};

/**
 * API별 성공 응답. status는 처음 요청했을 때의 HTTP 상태다.
 * @type {Record<string, { status: number, body: { code: string, data: unknown } }>}
 */
export const SUCCESS = {
  'API-01': { status: 201, body: { code: 'SIGNUP_COMPLETED', data: { memberId: '101' } } },
  'API-02': {
    status: 200,
    body: {
      code: 'LOGIN_COMPLETED',
      data: {
        accessToken: 'mock-access-token',
        tokenType: 'Bearer',
        expiresInSeconds: 3600,
        member: { memberId: '101', name: '이준희', role: 'USER' },
      },
    },
  },
  'API-03': { status: 200, body: { code: 'POPUP_LIST', data: pageOf([POPUP_SUMMARY]) } },
  'API-04': { status: 200, body: { code: 'POPUP_DETAIL', data: POPUP_DETAIL } },
  'API-05': {
    status: 200,
    body: { code: 'SERVER_TIME', data: { serverTime: '2026-12-20T13:59:50.000+09:00' } },
  },
  'API-06': { status: 200, body: MY_STATUS_BODIES.QUEUE_WAITING },
  'API-07': {
    status: 201,
    body: {
      code: 'QUEUE_WAITING',
      data: { ...MY_STATUS_BODIES.QUEUE_WAITING.data, serverTime: '2026-12-20T14:00:01+09:00' },
    },
  },
  'API-08': {
    status: 200,
    body: {
      code: 'QUEUE_STATUS',
      data: {
        popupId: FIXTURE_POPUP_ID,
        currentEntryNumber: 3100,
        observedAt: '2026-12-20T14:00:10+09:00',
      },
    },
  },
  'API-09': { status: 200, body: { code: 'ENTRY_GRANTED', data: ENTRY } },
  'API-10': {
    status: 200,
    body: {
      code: 'ENTRY_STARTED',
      data: {
        entryId: ENTRY.entryId,
        startedAt: STARTED_ENTRY.startedAt,
        expiresAt: STARTED_ENTRY.expiresAt,
        remainingSeconds: 300,
        serverTime: '2026-12-20T14:00:25+09:00',
      },
    },
  },
  'API-11': {
    status: 200,
    body: {
      code: 'TIME_SLOT_LIST',
      data: {
        popupId: FIXTURE_POPUP_ID,
        maxCompanions: 1,
        timeSlots: [
          { ...TIME_SLOT, remainingCapacity: 12, status: 'AVAILABLE' },
          {
            slotId: '702',
            startsAt: '2026-12-21T14:00:00+09:00',
            endsAt: '2026-12-21T15:00:00+09:00',
            remainingCapacity: 0,
            status: 'SOLD_OUT',
          },
        ],
        observedAt: '2026-12-20T14:00:30+09:00',
      },
    },
  },
  'API-12': {
    status: 201,
    body: {
      code: 'RESERVATION_CONFIRMED',
      data: {
        reservationId: FIXTURE_RESERVATION_ID,
        reservationNumber: RESERVATION_DETAIL.reservationNumber,
        popupId: FIXTURE_POPUP_ID,
        slotId: TIME_SLOT.slotId,
        createdAt: RESERVATION_DETAIL.createdAt,
      },
    },
  },
  'API-13': { status: 200, body: { code: 'RESERVATION_DETAIL', data: RESERVATION_DETAIL } },
  'API-14': {
    status: 200,
    body: { code: 'MY_RESERVATION_LIST', data: pageOf([RESERVATION_DETAIL]) },
  },
  'API-15': {
    status: 201,
    body: {
      code: 'POPUP_CREATED',
      data: { popupId: FIXTURE_POPUP_ID, createdAt: '2026-12-19T10:00:00+09:00' },
    },
  },
  'API-16': {
    status: 200,
    body: {
      code: 'HOST_POPUP_LIST',
      data: pageOf([{ ...POPUP_SUMMARY, createdAt: '2026-12-19T10:00:00+09:00' }]),
    },
  },
  'API-17': {
    status: 200,
    body: {
      code: 'HOST_POPUP_DETAIL',
      data: {
        ...POPUP_DETAIL,
        timeSlots: [{ ...TIME_SLOT, capacity: 20 }],
        createdAt: '2026-12-19T10:00:00+09:00',
      },
    },
  },
  'API-18': {
    status: 202,
    body: {
      code: 'CLIENT_ERROR_ACCEPTED',
      data: { eventId: 'a8b422dd-c601-4cc4-8ec3-9f4ace8f74d0' },
    },
  },
};

/**
 * 실패 응답 본문 (docs/03-api.md 3절의 모양).
 * @param {string} code
 * @param {{ message?: string, fieldErrors?: { field: string, reason: string }[] }} [options]
 */
export const errorBody = (code, { message = '요청을 처리하지 못했어요.', fieldErrors = [] } = {}) => ({
  code,
  message,
  fieldErrors,
});

/** 앞단(로드 밸런서, Nginx)이 과부하로 거절할 때의 HTML 본문 */
export const BUSY_HTML = '<html><head><title>503 Service Temporarily Unavailable</title></head>'
  + '<body><h1>503 Service Temporarily Unavailable</h1></body></html>';
