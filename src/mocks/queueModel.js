import { errorBody } from './fixtures/responses.js';
import { toKstIso } from './mockTime.js';

// 움직이는 가짜 대기열 (docs/04-resilience.md 14절 "정상 흐름"). API-06·07·08·09가 함께 쓴다.
// 현재 입장 번호는 처음 쓴 때부터 ADVANCE_MS마다 1씩 오른다. 번호표는 그때의 현재 번호 + AHEAD다.
// 새로고침해도 같은 번호가 나오게 sessionStorage에 둔다 (?mock=off나 탭을 닫으면 지워진다).
// 응답 모양은 docs/03-api.md API-06~09와 같다. 실제 서버의 규칙(유예 3분 등)을 흉내 낼 뿐이다.

const STORAGE_KEY = 'popeye.mock.queue';
const FIRST_NUMBER = 3100;
const ADVANCE_MS = 2_000;
const AHEAD = 8;
const ENTRY_GRACE_MS = 3 * 60 * 1000;
const AUTO_START_MS = 60 * 1000;

// sessionStorage를 쓸 수 없는 곳(msw/node 테스트)에서는 메모리에 둔다
const memory = { state: null };

const storage = () => globalThis.sessionStorage ?? null;

const read = () => {
  try {
    const saved = storage()?.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : memory.state;
  } catch {
    return memory.state;
  }
};

const write = (state) => {
  memory.state = state;
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 메모리에만 둔다
  }
};

/** 대기열을 처음 상태로 되돌린다 (?mock=off) */
export const resetQueueModel = () => {
  memory.state = null;
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    // 메모리만 비운다
  }
};

const load = (nowMs) => {
  const saved = read();
  if (saved) return saved;
  const state = { startedAtMs: nowMs, popups: {} };
  write(state);
  return state;
};

const currentNumber = (state, nowMs) => {
  return FIRST_NUMBER + Math.floor(Math.max(0, nowMs - state.startedAtMs) / ADVANCE_MS);
};

/** 이 번호의 차례가 온 때 */
const calledAtMs = (state, number) => state.startedAtMs + (number - FIRST_NUMBER) * ADVANCE_MS;

const popupOf = (state, popupId) => state.popups[popupId] ?? {
  ticket: null,
  entry: null,
  reservationId: null,
};

const savePopup = (state, popupId, popup) => {
  write({ ...state, popups: { ...state.popups, [popupId]: popup } });
};

/** API-06의 상태 code */
const statusOf = (state, popup, nowMs) => {
  if (popup.reservationId) return 'RESERVATION_CONFIRMED';
  if (popup.entry) return 'ENTRY_GRANTED';
  if (!popup.ticket) return 'NOT_QUEUED';
  if (currentNumber(state, nowMs) < popup.ticket.number) return 'QUEUE_WAITING';
  const deadline = calledAtMs(state, popup.ticket.number) + ENTRY_GRACE_MS;
  return nowMs <= deadline ? 'QUEUE_READY' : 'TURN_MISSED';
};

const ticketView = (state, ticket, nowMs) => {
  const called = currentNumber(state, nowMs) >= ticket.number;
  const calledAt = calledAtMs(state, ticket.number);
  return {
    ticketId: ticket.ticketId,
    number: ticket.number,
    issuedAt: toKstIso(ticket.issuedAtMs),
    calledAt: called ? toKstIso(calledAt) : null,
    entryDeadlineAt: called ? toKstIso(calledAt + ENTRY_GRACE_MS) : null,
  };
};

const entryView = (popupId, entry, nowMs) => ({
  popupId,
  entryId: entry.entryId,
  ticketId: entry.ticketId,
  entryToken: entry.entryToken,
  enteredAt: toKstIso(entry.enteredAtMs),
  autoStartsAt: toKstIso(entry.enteredAtMs + AUTO_START_MS),
  startedAt: null,
  expiresAt: null,
  remainingSeconds: null,
  serverTime: toKstIso(nowMs),
});

const myStatusBody = (state, popupId, nowMs) => {
  const popup = popupOf(state, popupId);
  return {
    code: statusOf(state, popup, nowMs),
    data: {
      popupId,
      ticket: popup.ticket ? ticketView(state, popup.ticket, nowMs) : null,
      entry: popup.entry ? entryView(popupId, popup.entry, nowMs) : null,
      reservationId: popup.reservationId,
      serverTime: toKstIso(nowMs),
    },
  };
};

const fail = (status, code, message) => ({ status, body: errorBody(code, { message }) });

const newTicket = (state, nowMs) => {
  const number = currentNumber(state, nowMs) + AHEAD;
  return { ticketId: `ticket-${number}`, number, issuedAtMs: nowMs };
};

/**
 * API-06 이 팝업에서 내 상태
 * @param {string} popupId
 * @param {number} nowMs 가짜 서버의 지금
 */
export const myStatus = (popupId, nowMs) => {
  const state = load(nowMs);
  return { status: 200, body: myStatusBody(state, popupId, nowMs) };
};

/**
 * API-07 번호표 발급. 유효한 번호표가 있으면 같은 번호표를 200으로 돌려준다.
 * @param {string} popupId
 * @param {{ requeueFromTicketId?: string }} body
 * @param {number} nowMs
 */
export const issueTicket = (popupId, body, nowMs) => {
  const state = load(nowMs);
  const popup = popupOf(state, popupId);
  const status = statusOf(state, popup, nowMs);
  if (status === 'RESERVATION_CONFIRMED') return fail(409, 'ALREADY_RESERVED', '이미 예약했어요.');
  if (status === 'ENTRY_GRANTED') return fail(409, 'ALREADY_ENTERED', '이미 입장했어요.');
  if (status === 'QUEUE_WAITING' || status === 'QUEUE_READY') {
    return { status: 200, body: myStatusBody(state, popupId, nowMs) };
  }
  const requeueFrom = body?.requeueFromTicketId;
  if (status === 'TURN_MISSED' && !requeueFrom) {
    return fail(409, 'TURN_MISSED', '이미 지나간 번호예요.');
  }
  if (status === 'TURN_MISSED' && requeueFrom !== popup.ticket.ticketId) {
    return fail(409, 'QUEUE_TICKET_CHANGED', '번호표가 바뀌었어요.');
  }
  savePopup(state, popupId, { ...popup, ticket: newTicket(state, nowMs) });
  return { status: 201, body: myStatusBody(load(nowMs), popupId, nowMs) };
};

/**
 * API-08 현재 입장 번호. 누구에게나 같은 값이다.
 * @param {string} popupId
 * @param {number} nowMs
 */
export const queueStatus = (popupId, nowMs) => {
  const state = load(nowMs);
  return {
    status: 200,
    body: {
      code: 'QUEUE_STATUS',
      data: {
        popupId,
        currentEntryNumber: currentNumber(state, nowMs),
        observedAt: toKstIso(nowMs),
      },
    },
  };
};

/**
 * API-09 입장. 같은 번호표에는 같은 입장 권한을 돌려준다.
 * @param {string} popupId
 * @param {{ ticketId?: string }} body
 * @param {number} nowMs
 */
export const enter = (popupId, body, nowMs) => {
  const state = load(nowMs);
  const popup = popupOf(state, popupId);
  const status = statusOf(state, popup, nowMs);
  if (status === 'RESERVATION_CONFIRMED') {
    return {
      status: 200,
      body: { code: 'RESERVATION_CONFIRMED', data: { reservationId: popup.reservationId } },
    };
  }
  if (!popup.ticket) return fail(403, 'NO_TICKET', '번호표가 없어요.');
  if (body?.ticketId !== popup.ticket.ticketId) {
    return fail(409, 'QUEUE_TICKET_CHANGED', '번호표가 바뀌었어요.');
  }
  if (status === 'QUEUE_WAITING') return fail(403, 'NOT_YOUR_TURN', '아직 차례가 아니에요.');
  if (status === 'TURN_MISSED') return fail(409, 'TURN_MISSED', '이미 지나간 번호예요.');
  const entry = popup.entry ?? {
    entryId: `entry-${popup.ticket.number}`,
    ticketId: popup.ticket.ticketId,
    entryToken: `mock-entry-token-${popup.ticket.number}`,
    enteredAtMs: nowMs,
  };
  if (!popup.entry) savePopup(state, popupId, { ...popup, entry });
  return { status: 200, body: { code: 'ENTRY_GRANTED', data: entryView(popupId, entry, nowMs) } };
};

/**
 * turn-missed 시나리오: 이 팝업에 차례가 온 지 3분이 넘은 번호표를 둔다. 이미 번호표가 있으면 두지 않는다.
 * @param {string} popupId
 * @param {number} nowMs
 */
export const seedMissedTicket = (popupId, nowMs) => {
  const state = load(nowMs);
  const popup = popupOf(state, popupId);
  if (popup.ticket || popup.entry || popup.reservationId) return;
  const number = currentNumber(state, nowMs) - (ENTRY_GRACE_MS / ADVANCE_MS) - 30;
  const ticket = { ticketId: `ticket-${number}`, number, issuedAtMs: nowMs - ENTRY_GRACE_MS * 2 };
  savePopup(state, popupId, { ...popup, ticket });
};
