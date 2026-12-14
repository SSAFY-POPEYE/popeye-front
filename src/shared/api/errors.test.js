import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { ApiError } from './http.js';
import {
  ERROR_ACTION,
  ERROR_CODES,
  UNKNOWN_ERROR_MESSAGE,
  resolveError,
} from './errors.js';

// docs/03-api.md 4절의 표 그대로 (code, 상태)
const SPEC_CODES = [
  ['VALIDATION_FAILED', 400],
  ['LOGIN_FAILED', 401],
  ['UNAUTHORIZED', 401],
  ['QUEUE_NOT_OPEN', 403],
  ['NO_TICKET', 403],
  ['NOT_YOUR_TURN', 403],
  ['NOT_ENTERED', 403],
  ['ENTRY_EXPIRED', 403],
  ['POPUP_NOT_FOUND', 404],
  ['RESERVATION_NOT_FOUND', 404],
  ['TIME_SLOT_NOT_FOUND', 404],
  ['EMAIL_DUPLICATED', 409],
  ['ALREADY_RESERVED', 409],
  ['ALREADY_ENTERED', 409],
  ['TURN_MISSED', 409],
  ['QUEUE_TICKET_CHANGED', 409],
  ['SLOT_SOLD_OUT', 409],
  ['POPUP_SOLD_OUT', 409],
  ['ENTRY_NOT_STARTED', 409],
  ['IDEMPOTENCY_KEY_REUSED', 409],
  ['REQUEST_IN_PROGRESS', 409],
  ['PAYLOAD_TOO_LARGE', 413],
];

const ACTIONS = Object.values(ERROR_ACTION);
const httpError = (status, code) => new ApiError({ kind: 'http', status, code });

describe('ERROR_CODES', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('03-api 4절의 code 22개에 모두 처리가 있다', () => {
    expect(SPEC_CODES).toHaveLength(22);
    SPEC_CODES.forEach(([code, status]) => {
      expect(ERROR_CODES[code], code).toBeDefined();
      expect(ERROR_CODES[code].status, code).toBe(status);
      expect(ACTIONS, code).toContain(ERROR_CODES[code].action);
    });
  });

  it('기반시설 code 4개는 다시 시도한다', () => {
    ['INTERNAL_ERROR', 'UPSTREAM_ERROR', 'SERVICE_BUSY', 'GATEWAY_TIMEOUT'].forEach((code) => {
      expect(ERROR_CODES[code].action).toBe(ERROR_ACTION.RETRY);
    });
  });

  it('명세 문구를 그대로 돌려준다', () => {
    expect(resolveError(httpError(409, 'SLOT_SOLD_OUT'))).toEqual({
      code: 'SLOT_SOLD_OUT',
      action: ERROR_ACTION.REFETCH_TIME_SLOTS,
      message: '방금 마감된 시간대예요',
      known: true,
    });
    expect(resolveError(httpError(401, 'LOGIN_FAILED')).message)
      .toBe('이메일 또는 비밀번호가 맞지 않아요');
  });

  it('시간 초과, 네트워크 끊김, 본문 없는 5xx는 다시 시도한다', () => {
    [
      new ApiError({ kind: 'timeout' }),
      new ApiError({ kind: 'network' }),
      httpError(503, null),
      httpError(502, null),
    ].forEach((error) => {
      expect(resolveError(error).action).toBe(ERROR_ACTION.RETRY);
    });
  });

  it('모르는 code에도 기본 처리가 있다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(resolveError(httpError(409, 'SOMETHING_NEW'))).toEqual({
      code: 'SOMETHING_NEW',
      action: ERROR_ACTION.SHOW_FAILED,
      message: UNKNOWN_ERROR_MESSAGE,
      known: false,
    });
    // 대기·예약 흐름에서는 API-06으로 상태를 다시 확인한다
    expect(resolveError(httpError(403, 'SOMETHING_NEW'), { inFlow: true }).action)
      .toBe(ERROR_ACTION.RECHECK_MY_STATUS);
    // code가 없는 4xx와 ApiError가 아닌 오류도 멈추지 않는다
    expect(resolveError(httpError(418, null)).action).toBe(ERROR_ACTION.SHOW_FAILED);
    expect(resolveError(new TypeError('boom')).action).toBe(ERROR_ACTION.SHOW_FAILED);
    expect(warn).toHaveBeenCalled();
  });
});
