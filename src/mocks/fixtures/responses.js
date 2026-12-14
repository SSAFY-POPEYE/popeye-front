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

/**
 * 방문 시간대 예시를 만든다. 날짜마다 시작 시각 목록대로 한 시간짜리 시간대를 만든다.
 * @param {number} firstSlotId 첫 slotId. 하나씩 늘린다
 * @param {Record<string, number[]>} hoursByDate { '2026-12-21': [13, 14] }
 */
const slotsOf = (firstSlotId, hoursByDate) => Object.entries(hoursByDate)
  .flatMap(([date, hours]) => hours.map((hour) => ({ date, hour })))
  .map(({ date, hour }, index) => ({
    slotId: String(firstSlotId + index),
    startsAt: `${date}T${String(hour).padStart(2, '0')}:00:00+09:00`,
    endsAt: `${date}T${String(hour + 1).padStart(2, '0')}:00:00+09:00`,
  }));

const POPUP_SUMMARY = {
  popupId: FIXTURE_POPUP_ID,
  name: 'POP-EYE 체험 팝업',
  location: '서울 성동구',
  operationStartDate: '2026-12-21',
  operationEndDate: '2026-12-23',
  bookingOpensAt: '2026-12-20T14:00:00+09:00',
  status: 'UPCOMING',
};

/**
 * API-03(팝업 목록)의 예시. 서버처럼 예약 오픈 시각이 빠른 순서다 (03-api API-03).
 * 501이 첫 예시이고, 나머지는 목록 화면의 상태 3가지를 보이려고 넣었다.
 */
export const POPUP_SUMMARIES = [
  {
    popupId: '503',
    name: '오로라 캔들 쇼룸',
    location: '부산 부산진구 전포동',
    operationStartDate: '2026-12-12',
    operationEndDate: '2026-12-20',
    bookingOpensAt: '2026-12-08T14:00:00+09:00',
    status: 'SOLD_OUT',
  },
  {
    popupId: '502',
    name: '포근포근 니트 마켓',
    location: '대구 중구 동성로',
    operationStartDate: '2026-12-19',
    operationEndDate: '2026-12-25',
    bookingOpensAt: '2026-12-10T12:00:00+09:00',
    status: 'OPEN',
  },
  {
    popupId: '504',
    name: '솜사탕 클럽 팝업스토어',
    location: '서울 성동구 성수동',
    operationStartDate: '2026-12-20',
    operationEndDate: '2026-12-23',
    bookingOpensAt: '2026-12-15T14:00:00+09:00',
    status: 'UPCOMING',
  },
  {
    popupId: '505',
    name: '미드나잇 레코드 페어',
    location: '서울 마포구 연남동',
    operationStartDate: '2026-12-26',
    operationEndDate: '2026-12-27',
    bookingOpensAt: '2026-12-18T20:00:00+09:00',
    status: 'UPCOMING',
  },
  POPUP_SUMMARY,
];

const POPUP_DETAIL = {
  ...POPUP_SUMMARY,
  description: '팝업 소개',
  maxCompanions: 1,
  // 701, 702는 API-11 예시의 시간대와 같다
  timeSlots: slotsOf(701, {
    '2026-12-21': [13, 14, 15],
    '2026-12-22': [13, 14, 15],
    '2026-12-23': [13, 15],
  }),
};

const summaryOf = (popupId) => POPUP_SUMMARIES.find((popup) => popup.popupId === popupId);

/**
 * API-04(팝업 상세)의 예시. 키는 popupId다. 여기 없는 popupId는 404 POPUP_NOT_FOUND다.
 * @type {Record<string, Object>}
 */
export const POPUP_DETAILS = {
  [FIXTURE_POPUP_ID]: POPUP_DETAIL,
  503: {
    ...summaryOf('503'),
    description: '겨울 향 캔들을 직접 맡아 보고 고르는 쇼룸이에요.',
    maxCompanions: 2,
    timeSlots: slotsOf(731, { '2026-12-19': [11, 12], '2026-12-20': [11, 12] }),
  },
  502: {
    ...summaryOf('502'),
    description: '손뜨개 작가 12팀이 모인 니트 마켓이에요.\n입장할 때 예약 번호를 보여 주세요.',
    maxCompanions: 1,
    timeSlots: slotsOf(721, { '2026-12-19': [12, 13, 14], '2026-12-20': [12, 13] }),
  },
  504: {
    ...summaryOf('504'),
    description: '솜사탕 클럽의 겨울 한정 굿즈를 가장 먼저 만나는 팝업이에요. '
      + '방문 시간대를 예약한 분만 입장할 수 있어요.',
    maxCompanions: 2,
    timeSlots: slotsOf(741, {
      '2026-12-20': [11, 12, 13, 14, 15, 16],
      '2026-12-21': [11, 12, 13, 14, 15, 16],
      '2026-12-22': [11, 12, 13],
      '2026-12-23': [11, 12, 13],
    }),
  },
  505: {
    ...summaryOf('505'),
    description: 'LP와 카세트를 사고팔 수 있는 이틀짜리 레코드 페어예요.',
    maxCompanions: 0,
    timeSlots: slotsOf(761, { '2026-12-26': [18, 19, 20], '2026-12-27': [18, 19] }),
  },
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

/**
 * 목록 응답의 data (03-api 1절 "페이지"). 첫 페이지에 모두 들어 있다.
 * @param {Array<*>} items
 */
export const pageOf = (items) => ({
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
  'API-03': { status: 200, body: { code: 'POPUP_LIST', data: pageOf(POPUP_SUMMARIES) } },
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
