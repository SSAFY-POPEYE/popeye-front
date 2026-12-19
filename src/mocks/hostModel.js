import {
  FIXTURE_POPUP_ID,
  POPUP_DETAILS,
  errorBody,
} from './fixtures/responses.js';
import { toKstIso } from './mockTime.js';

// 팝업 등록과 관리하는 팝업의 가짜 서버 (docs/03-api.md API-15~17). 8단계(FN-12, FN-13)가 쓴다.
// 등록한 팝업을 sessionStorage에 두어 화면을 옮겨도 남게 한다. ?mock=off로 지운다.
// 가짜 서버에서 로그인한 회원은 한 명이라 등록한 팝업은 모두 "내 팝업"이다.
// 등록한 팝업은 공개 목록(API-03)과 상세(API-04)에도 나온다. 줄 서기와 예약은 흉내 내지 않는다.
// 실제 서버의 규칙(같은 키 같은 결과, 입력 규칙)을 흉내 낼 뿐이다.

const STORAGE_KEY = 'popeye.mock.host';
const FIRST_POPUP_ID = 9001;
/** 예시 팝업 501을 처음부터 내 팝업으로 둔다 (API-16·17 예시와 같다) */
const SEED_CREATED_AT = '2026-12-19T10:00:00+09:00';
const SEED_CAPACITY = 20;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const memory = { state: null };

const storage = () => globalThis.sessionStorage ?? null;

const initialState = () => {
  const seed = POPUP_DETAILS[FIXTURE_POPUP_ID];
  return {
    popups: [{
      ...seed,
      timeSlots: seed.timeSlots.map((timeSlot) => ({ ...timeSlot, capacity: SEED_CAPACITY })),
      createdAt: SEED_CREATED_AT,
    }],
    keys: {},
    nextId: FIRST_POPUP_ID,
  };
};

const loadState = () => {
  if (memory.state) return memory.state;
  try {
    const saved = storage()?.getItem(STORAGE_KEY);
    memory.state = saved ? JSON.parse(saved) : initialState();
  } catch {
    memory.state = initialState();
  }
  return memory.state;
};

const saveState = (state) => {
  memory.state = state;
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 메모리에만 둔다
  }
};

/** 등록한 팝업을 처음 상태로 되돌린다 (?mock=off) */
export const resetHostModel = () => {
  memory.state = null;
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    // 메모리만 비운다
  }
};

const kstDateOf = (ms) => new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 10);

/** 운영 종료일이 지났으면 ENDED, 오픈 시각이 지났으면 OPEN, 아니면 UPCOMING */
const statusOf = (popup, nowMs) => {
  if (popup.operationEndDate < kstDateOf(nowMs)) return 'ENDED';
  return nowMs >= Date.parse(popup.bookingOpensAt) ? 'OPEN' : 'UPCOMING';
};

const summaryOf = (popup, nowMs) => ({
  popupId: popup.popupId,
  name: popup.name,
  location: popup.location,
  operationStartDate: popup.operationStartDate,
  operationEndDate: popup.operationEndDate,
  bookingOpensAt: popup.bookingOpensAt,
  status: statusOf(popup, nowMs),
});

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isWholeNumber = (value, min) => Number.isInteger(value) && value >= min;
const timeOf = (value) => (typeof value === 'string' ? Date.parse(value) : Number.NaN);

/** 시간대마다 규칙을 검사한다. 앞 시간대와 겹치면 그 번호를 알려 준다 */
const timeSlotErrors = (body) => {
  const slots = Array.isArray(body.timeSlots) ? body.timeSlots : [];
  if (slots.length === 0) return [{ field: 'timeSlots', reason: '시간대를 하나 이상 넣어 주세요.' }];
  return slots.flatMap((slot, index) => {
    const path = `timeSlots[${index}]`;
    const startMs = timeOf(slot.startsAt);
    const endMs = timeOf(slot.endsAt);
    const errors = [];
    if (Number.isNaN(startMs)) errors.push({ field: `${path}.startsAt`, reason: '시각 형식이 아니에요.' });
    if (Number.isNaN(endMs)) errors.push({ field: `${path}.endsAt`, reason: '시각 형식이 아니에요.' });
    if (!isWholeNumber(slot.capacity, 1)) {
      errors.push({ field: `${path}.capacity`, reason: '정원은 1건 이상이어야 해요.' });
    }
    if (errors.length > 0) return errors;
    if (endMs <= startMs) {
      return [{ field: `${path}.endsAt`, reason: '종료 시각은 시작 시각보다 늦어야 해요.' }];
    }
    const inPeriod = kstDateOf(startMs) >= body.operationStartDate
      && kstDateOf(endMs - 1) <= body.operationEndDate;
    if (!inPeriod) return [{ field: `${path}.startsAt`, reason: '운영 기간 안이어야 해요.' }];
    const overlapped = slots.slice(0, index).findIndex((other) => {
      return startMs < timeOf(other.endsAt) && timeOf(other.startsAt) < endMs;
    });
    if (overlapped >= 0) {
      return [{ field: `${path}.startsAt`, reason: `${overlapped + 1}번 시간대와 겹쳐요.` }];
    }
    return [];
  });
};

/**
 * API-15의 입력 규칙 (docs/02-screens.md FN-13). 틀린 곳을 fieldErrors 모양으로 돌려준다.
 * @param {Object} body
 * @param {number} nowMs
 * @returns {{ field: string, reason: string }[]}
 */
const validate = (body, nowMs) => {
  const errors = ['name', 'location', 'description']
    .filter((field) => !isText(body[field]))
    .map((field) => ({ field, reason: '비어 있으면 안 돼요.' }));
  const datesOk = ['operationStartDate', 'operationEndDate'].every((field) => {
    return typeof body[field] === 'string' && DATE_PATTERN.test(body[field]);
  });
  if (!datesOk) {
    errors.push({ field: 'operationStartDate', reason: '날짜 형식이 아니에요.' });
  } else if (body.operationEndDate < body.operationStartDate) {
    errors.push({ field: 'operationEndDate', reason: '종료일은 시작일과 같거나 늦어야 해요.' });
  }
  if (!isWholeNumber(body.maxCompanions, 0)) {
    errors.push({ field: 'maxCompanions', reason: '0 이상이어야 해요.' });
  }
  const slotErrors = datesOk ? timeSlotErrors(body) : [];
  const opensAtMs = timeOf(body.bookingOpensAt);
  const startTimes = (Array.isArray(body.timeSlots) ? body.timeSlots : [])
    .map((slot) => timeOf(slot.startsAt))
    .filter((ms) => !Number.isNaN(ms));
  if (Number.isNaN(opensAtMs)) {
    errors.push({ field: 'bookingOpensAt', reason: '시각 형식이 아니에요.' });
  } else if (opensAtMs <= nowMs) {
    errors.push({ field: 'bookingOpensAt', reason: '지금보다 늦어야 해요.' });
  } else if (startTimes.length > 0 && opensAtMs >= Math.min(...startTimes)) {
    errors.push({ field: 'bookingOpensAt', reason: '가장 이른 방문 시간대보다 빨라야 해요.' });
  }
  return [...errors, ...slotErrors];
};

const created = (status, popup) => ({
  status,
  body: { code: 'POPUP_CREATED', data: { popupId: popup.popupId, createdAt: popup.createdAt } },
});

/**
 * API-15 팝업 등록. 같은 키와 같은 본문이면 처음 만든 팝업을 200으로, 다른 본문이면 409.
 * @param {Object} body
 * @param {string|null} idempotencyKey
 * @param {number} nowMs
 * @returns {{ status: number, body: Object }}
 */
export const createHostPopup = (body, idempotencyKey, nowMs) => {
  const state = loadState();
  const bodyText = JSON.stringify(body);
  const previous = idempotencyKey ? state.keys[idempotencyKey] : null;
  if (previous) {
    if (previous.body !== bodyText) {
      return {
        status: 409,
        body: errorBody('IDEMPOTENCY_KEY_REUSED', { message: '같은 키로 다른 내용을 보냈어요.' }),
      };
    }
    return created(200, state.popups.find((popup) => popup.popupId === previous.popupId));
  }
  const fieldErrors = validate(body, nowMs);
  if (fieldErrors.length > 0) {
    return {
      status: 400,
      body: errorBody('VALIDATION_FAILED', { message: '입력한 내용을 확인해 주세요.', fieldErrors }),
    };
  }
  const popupId = String(state.nextId);
  const popup = {
    popupId,
    name: body.name.trim(),
    location: body.location.trim(),
    description: body.description,
    operationStartDate: body.operationStartDate,
    operationEndDate: body.operationEndDate,
    bookingOpensAt: body.bookingOpensAt,
    maxCompanions: body.maxCompanions,
    timeSlots: body.timeSlots.map((slot, index) => ({
      slotId: `${popupId}${String(index + 1).padStart(2, '0')}`,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      capacity: slot.capacity,
    })),
    createdAt: toKstIso(nowMs),
  };
  saveState({
    popups: [...state.popups, popup],
    keys: idempotencyKey
      ? { ...state.keys, [idempotencyKey]: { body: bodyText, popupId } }
      : state.keys,
    nextId: state.nextId + 1,
  });
  return created(201, popup);
};

/**
 * API-16 관리하는 팝업 목록. 등록 시각 내림차순 (03-api API-16 제안). 운영이 끝난 팝업도 나온다.
 * @param {number} nowMs
 */
export const hostPopupList = (nowMs) => [...loadState().popups]
  .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  .map((popup) => ({ ...summaryOf(popup, nowMs), createdAt: popup.createdAt }));

/**
 * API-17 관리하는 팝업 상세. 없으면 404 POPUP_NOT_FOUND.
 * @param {string} popupId
 * @param {number} nowMs
 * @returns {{ status: number, body: Object }}
 */
export const hostPopupDetail = (popupId, nowMs) => {
  const popup = loadState().popups.find((item) => item.popupId === popupId);
  if (!popup) {
    return {
      status: 404,
      body: errorBody('POPUP_NOT_FOUND', { message: '찾을 수 없는 팝업이에요.' }),
    };
  }
  return {
    status: 200,
    body: { code: 'HOST_POPUP_DETAIL', data: { ...popup, status: statusOf(popup, nowMs) } },
  };
};

/** 화면에서 등록한 팝업만 (예시 팝업 501은 공개 예시에 이미 있다) */
const createdPopups = () => loadState().popups.filter((popup) => {
  return popup.popupId !== FIXTURE_POPUP_ID;
});

/**
 * 공개 목록(API-03)에 더할 팝업. 운영이 끝난 팝업은 뺀다 (03-api API-03).
 * @param {number} nowMs
 */
export const publicSummaries = (nowMs) => createdPopups()
  .map((popup) => summaryOf(popup, nowMs))
  .filter((summary) => summary.status !== 'ENDED');

/**
 * 공개 상세(API-04)에 더할 팝업. 키는 popupId. 정원과 등록 시각은 빼고 준다.
 * @param {number} nowMs
 * @returns {Record<string, Object>}
 */
export const publicDetails = (nowMs) => Object.fromEntries(createdPopups().map((popup) => [
  popup.popupId,
  {
    ...summaryOf(popup, nowMs),
    description: popup.description,
    maxCompanions: popup.maxCompanions,
    timeSlots: popup.timeSlots.map(({ slotId, startsAt, endsAt }) => ({
      slotId,
      startsAt,
      endsAt,
    })),
  },
]));
