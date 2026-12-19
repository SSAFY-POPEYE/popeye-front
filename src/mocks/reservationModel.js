import {
  FIXTURE_RESERVATION_ID,
  POPUP_DETAILS,
  SUCCESS,
  errorBody,
} from './fixtures/responses.js';
import { toKstIso } from './mockTime.js';
import {
  entryTimes,
  fail,
  loadState,
  popupOf,
  remainingSecondsOf,
  saveState,
  statusOf,
} from './queueModel.js';

// 가짜 예약 서버 (docs/04-resilience.md 14절). API-10~14가 쓴다.
// 대기열 모형(queueModel.js)과 같은 상태에 시간대별 남은 자리, 예약, Idempotency-Key를 함께 둔다.
// 실제 서버의 규칙(같은 키 같은 결과, 회원당 한 건, 만료 경계)을 흉내 낼 뿐이다 (docs/03-api.md API-10~12).

/** 시간대 순서대로 돌려 쓰는 처음 남은 자리. 마감, 적음(LOW_SEATS 이하), 넉넉함이 섞이게 한다 */
const SEAT_PATTERN = [0, 3, 12, 21, 30, 30];
const FIRST_RESERVATION_ID = 20001;

const EXPIRED_MESSAGE = '예약 시간이 끝났어요. 예약하려면 다시 줄을 서 주세요.';

/** 이 팝업의 시간대별 남은 자리 { slotId: 남은 자리 } */
const seatsOf = (state, popupId) => {
  const saved = state.seats?.[popupId];
  if (saved) return saved;
  const timeSlots = POPUP_DETAILS[popupId]?.timeSlots ?? [];
  return Object.fromEntries(timeSlots.map((timeSlot, index) => [
    timeSlot.slotId,
    SEAT_PATTERN[index % SEAT_PATTERN.length],
  ]));
};

const withSeats = (state, popupId, seats) => ({
  ...state,
  seats: { ...state.seats, [popupId]: seats },
});

const notFound = () => ({
  status: 404,
  body: errorBody('POPUP_NOT_FOUND', { message: '찾을 수 없는 팝업이에요.' }),
});

/**
 * 입장 토큰을 확인한다. 실패면 { failure }, 아니면 { popup, status }.
 * 확정 예약이 있으면 만료된 입장보다 예약이 먼저다.
 */
const checkEntry = (state, popupId, entryToken, nowMs) => {
  const popup = popupOf(state, popupId);
  if (!popup.entry || entryToken !== popup.entry.entryToken) {
    return { failure: fail(403, 'NOT_ENTERED', '입장하지 않았어요.') };
  }
  const status = statusOf(state, popup, nowMs);
  if (status === 'ENTRY_EXPIRED') return { failure: fail(403, 'ENTRY_EXPIRED', EXPIRED_MESSAGE) };
  return { popup, status };
};

/**
 * API-10 예약 제한 시간 시작. 같은 입장에는 처음의 시작 시각과 종료 시각이 유지된다.
 * @param {string} popupId
 * @param {string|null} entryToken X-Entry-Token
 * @param {number} nowMs
 */
export const startEntry = (popupId, entryToken, nowMs) => {
  if (!POPUP_DETAILS[popupId]) return notFound();
  const state = loadState(nowMs);
  const { failure, popup } = checkEntry(state, popupId, entryToken, nowMs);
  if (failure) return failure;
  const startedAtMs = entryTimes(popup.entry, nowMs).startedAtMs ?? nowMs;
  const entry = { ...popup.entry, startedAtMs };
  if (popup.entry.startedAtMs !== startedAtMs) {
    saveState({ ...state, popups: { ...state.popups, [popupId]: { ...popup, entry } } });
  }
  const { expiresAtMs } = entryTimes(entry, nowMs);
  return {
    status: 200,
    body: {
      code: 'ENTRY_STARTED',
      data: {
        entryId: entry.entryId,
        startedAt: toKstIso(startedAtMs),
        expiresAt: toKstIso(expiresAtMs),
        remainingSeconds: remainingSecondsOf(expiresAtMs, nowMs),
        serverTime: toKstIso(nowMs),
      },
    },
  };
};

const soldOut = (seats) => Object.values(seats).every((remaining) => remaining <= 0);

const popupSoldOut = () => fail(409, 'POPUP_SOLD_OUT', '모든 시간대가 마감됐어요.');

/**
 * API-11 시간대와 남은 자리. 모든 시간대가 0이면 409 POPUP_SOLD_OUT.
 * @param {string} popupId
 * @param {string|null} entryToken
 * @param {number} nowMs
 */
export const timeSlots = (popupId, entryToken, nowMs) => {
  const detail = POPUP_DETAILS[popupId];
  if (!detail) return notFound();
  const state = loadState(nowMs);
  const { failure } = checkEntry(state, popupId, entryToken, nowMs);
  if (failure) return failure;
  const seats = seatsOf(state, popupId);
  if (soldOut(seats)) return popupSoldOut();
  return {
    status: 200,
    body: {
      code: 'TIME_SLOT_LIST',
      data: {
        popupId,
        maxCompanions: detail.maxCompanions,
        timeSlots: detail.timeSlots.map((timeSlot) => {
          const remainingCapacity = Math.max(0, seats[timeSlot.slotId] ?? 0);
          return {
            ...timeSlot,
            remainingCapacity,
            status: remainingCapacity > 0 ? 'AVAILABLE' : 'SOLD_OUT',
          };
        }),
        observedAt: toKstIso(nowMs),
      },
    },
  };
};

const reservationBody = (reservation) => ({
  code: 'RESERVATION_CONFIRMED',
  data: {
    reservationId: reservation.reservationId,
    reservationNumber: reservation.reservationNumber,
    popupId: reservation.popupId,
    slotId: reservation.slotId,
    createdAt: toKstIso(reservation.createdAtMs),
  },
});

/**
 * API-12 예약. 같은 키와 같은 slotId는 저장한 예약을 200으로, 이미 예약했으면 그 예약을 200으로 준다.
 * @param {string} popupId
 * @param {{ entryToken: string|null, idempotencyKey: string|null, slotId?: string }} request
 * @param {number} nowMs
 */
export const reserve = (popupId, { entryToken, idempotencyKey, slotId }, nowMs) => {
  const detail = POPUP_DETAILS[popupId];
  if (!detail) return notFound();
  if (!idempotencyKey || typeof slotId !== 'string') {
    return fail(400, 'VALIDATION_FAILED', '입력한 내용을 확인해 주세요.');
  }
  const state = loadState(nowMs);
  const reservations = state.reservations ?? {};
  const keys = state.keys ?? {};

  const saved = keys[idempotencyKey];
  if (saved) {
    if (saved.popupId !== popupId || saved.slotId !== slotId) {
      return fail(409, 'IDEMPOTENCY_KEY_REUSED', '같은 키로 다른 내용을 보냈어요.');
    }
    return { status: 200, body: reservationBody(reservations[saved.reservationId]) };
  }

  const { failure, popup } = checkEntry(state, popupId, entryToken, nowMs);
  if (failure) return failure;
  // 다른 키(다른 탭)로 보내도 확정 예약은 하나다. 기존 예약을 그대로 돌려준다
  if (popup.reservationId) {
    return { status: 200, body: reservationBody(reservations[popup.reservationId]) };
  }
  if (entryTimes(popup.entry, nowMs).startedAtMs === null) {
    return fail(409, 'ENTRY_NOT_STARTED', '예약 제한 시간이 아직 시작되지 않았어요.');
  }
  if (!detail.timeSlots.some((timeSlot) => timeSlot.slotId === slotId)) {
    return fail(404, 'TIME_SLOT_NOT_FOUND', '없는 시간대예요.');
  }
  const seats = seatsOf(state, popupId);
  if (soldOut(seats)) return popupSoldOut();
  if ((seats[slotId] ?? 0) <= 0) return fail(409, 'SLOT_SOLD_OUT', '방금 마감된 시간대예요.');

  const reservationId = String(FIRST_RESERVATION_ID + Object.keys(reservations).length);
  const reservation = {
    reservationId,
    reservationNumber: `PE-MOCK-${reservationId}`,
    popupId,
    slotId,
    createdAtMs: nowMs,
  };
  saveState({
    ...withSeats(state, popupId, { ...seats, [slotId]: seats[slotId] - 1 }),
    popups: { ...state.popups, [popupId]: { ...popup, reservationId } },
    reservations: { ...reservations, [reservationId]: reservation },
    keys: { ...keys, [idempotencyKey]: { popupId, slotId, reservationId } },
  });
  return { status: 201, body: reservationBody(reservation) };
};

/**
 * slot-just-closed 시나리오: 이 시간대의 남은 자리를 0으로 만든다 (다른 회원이 막 예약함).
 * @param {string} popupId
 * @param {string} slotId
 * @param {number} nowMs
 */
export const closeSlot = (popupId, slotId, nowMs) => {
  const state = loadState(nowMs);
  saveState(withSeats(state, popupId, { ...seatsOf(state, popupId), [slotId]: 0 }));
};

/** 저장한 예약을 예약 상세(API-13의 data) 모양으로 */
const detailOf = (reservation) => {
  const popup = POPUP_DETAILS[reservation.popupId];
  const timeSlot = popup?.timeSlots.find((slot) => slot.slotId === reservation.slotId);
  return {
    reservationId: reservation.reservationId,
    reservationNumber: reservation.reservationNumber,
    popup: {
      popupId: reservation.popupId,
      name: popup?.name ?? '',
      location: popup?.location ?? '',
      maxCompanions: popup?.maxCompanions ?? 0,
    },
    timeSlot: {
      slotId: reservation.slotId,
      startsAt: timeSlot?.startsAt ?? null,
      endsAt: timeSlot?.endsAt ?? null,
    },
    createdAt: toKstIso(reservation.createdAtMs),
  };
};

/**
 * API-13 예약 상세. 가짜 서버의 회원은 한 사람이라 저장한 예약은 모두 내 예약이다.
 * 예시의 예약(10001)은 my-reserved, already-reserved 시나리오가 쓴다.
 * @param {string} reservationId
 * @param {number} nowMs
 */
export const reservationDetail = (reservationId, nowMs) => {
  const reservation = loadState(nowMs).reservations?.[reservationId];
  if (reservation) {
    return { status: 200, body: { code: 'RESERVATION_DETAIL', data: detailOf(reservation) } };
  }
  if (reservationId === FIXTURE_RESERVATION_ID) return SUCCESS['API-13'];
  return fail(404, 'RESERVATION_NOT_FOUND', '찾을 수 없는 예약이에요.');
};

/**
 * API-14의 items 전체. 만든 시각 내림차순, 같으면 reservationId 내림차순 (03-api API-14).
 * @param {number} nowMs
 */
export const myReservations = (nowMs) => {
  const reservations = Object.values(loadState(nowMs).reservations ?? {});
  return reservations
    .sort((a, b) => (b.createdAtMs - a.createdAtMs)
      || (Number(b.reservationId) - Number(a.reservationId)))
    .map(detailOf);
};
