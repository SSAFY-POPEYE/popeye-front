// 에러 code 표 (docs/03-api.md 2·4절). 화면은 message가 아니라 code로 고른다 (CLAUDE.md 규칙 7).
// 모르는 code가 와도 멈추지 않게 resolveError가 기본 처리를 돌려준다 (docs/04-resilience.md 12절).

/** 실패를 받은 화면이 할 일의 종류. 실제 처리는 각 기능이 한다. */
export const ERROR_ACTION = Object.freeze({
  /** 입력한 값은 그대로 두고 틀린 칸 아래에 fieldErrors의 reason을 보여준다 */
  SHOW_FIELD_ERRORS: 'show-field-errors',
  /** 보던 화면 위에 message(명세 문구)를 보여준다 */
  SHOW_MESSAGE: 'show-message',
  /**
   * 토큰을 지우고 로그인 화면으로. 로그인하면 보던 화면으로 돌아온다.
   * 이동은 http.js의 onUnauthorized(app/authGuard.js)가 이미 했다. 기능은 따로 할 일이 없다
   */
  GO_LOGIN: 'go-login',
  /** 팝업 상세로 보낸다 */
  GO_POPUP_DETAIL: 'go-popup-detail',
  /** 대기 화면 그대로. 다음 조회에서 조건이 맞으면 다시 입장을 요청한다 */
  STAY_IN_QUEUE: 'stay-in-queue',
  /** API-06으로 내 상태를 다시 확인해 맞는 화면으로 보낸다 (myStatus.js) */
  RECHECK_MY_STATUS: 'recheck-my-status',
  /** 시간대와 남은 자리(API-11)를 다시 조회한다 */
  REFETCH_TIME_SLOTS: 'refetch-time-slots',
  /** API-10을 부른 뒤 같은 제출을 같은 키로 다시 보낸다 */
  START_ENTRY_THEN_RESEND: 'start-entry-then-resend',
  /** 다시 보내지 않고 결과를 확인한다 (예약은 API-06, 팝업 등록은 API-16) */
  CONFIRM_RESULT: 'confirm-result',
  /** 매진 안내 */
  SHOW_SOLD_OUT: 'show-sold-out',
  /** 아무것도 하지 않는다 */
  IGNORE: 'ignore',
  /** 요청 종류의 재시도 규칙대로 한다 (retryPolicy.js). 보던 화면은 유지한다 */
  RETRY: 'retry',
  /** 보던 화면을 유지하고 "처리하지 못했어요"와 다시 시도 버튼을 보여준다 */
  SHOW_FAILED: 'show-failed',
});

const A = ERROR_ACTION;

/**
 * code → { 상태, 할 일, 명세 문구 }. message는 03-api 4절 "화면" 칸의 문구다.
 * 문구가 없는 것은 기능 단계에서 02-screens의 문구를 쓴다.
 */
export const ERROR_CODES = Object.freeze({
  // 03-api 4절 (노션 에러 코드 표 16개 + API 상세 제안 6개)
  VALIDATION_FAILED: { status: 400, action: A.SHOW_FIELD_ERRORS },
  LOGIN_FAILED: { status: 401, action: A.SHOW_MESSAGE, message: '이메일 또는 비밀번호가 맞지 않아요' },
  UNAUTHORIZED: { status: 401, action: A.GO_LOGIN },
  QUEUE_NOT_OPEN: { status: 403, action: A.SHOW_MESSAGE, message: '아직 열리지 않았어요' },
  NO_TICKET: { status: 403, action: A.GO_POPUP_DETAIL },
  NOT_YOUR_TURN: { status: 403, action: A.STAY_IN_QUEUE },
  NOT_ENTERED: { status: 403, action: A.SHOW_MESSAGE },
  // 보낸 예약의 결과가 미확정이면 기능이 API-06으로 확정 여부부터 확인한다
  ENTRY_EXPIRED: {
    status: 403,
    action: A.SHOW_MESSAGE,
    message: '예약 시간이 끝났어요. 예약하려면 다시 줄을 서 주세요',
  },
  POPUP_NOT_FOUND: { status: 404, action: A.SHOW_MESSAGE, message: '찾을 수 없는 팝업이에요' },
  RESERVATION_NOT_FOUND: { status: 404, action: A.SHOW_MESSAGE, message: '찾을 수 없는 예약이에요' },
  TIME_SLOT_NOT_FOUND: { status: 404, action: A.REFETCH_TIME_SLOTS },
  EMAIL_DUPLICATED: { status: 409, action: A.SHOW_MESSAGE, message: '이미 가입된 이메일이에요' },
  // API-07을 반복하지 않고 API-06에서 예약 ID를 확인해 이동한다
  ALREADY_RESERVED: {
    status: 409,
    action: A.RECHECK_MY_STATUS,
    message: '이미 예약한 팝업이에요',
  },
  ALREADY_ENTERED: { status: 409, action: A.RECHECK_MY_STATUS },
  // 새 번호를 자동으로 받지 않는다. 사용자가 다시 줄 서기를 눌러야 한다
  TURN_MISSED: { status: 409, action: A.SHOW_MESSAGE, message: '이미 지나간 번호예요' },
  QUEUE_TICKET_CHANGED: { status: 409, action: A.RECHECK_MY_STATUS },
  // 키를 버리고 시간대를 다시 조회한다. 새로 고른 제출은 새 키
  SLOT_SOLD_OUT: {
    status: 409,
    action: A.REFETCH_TIME_SLOTS,
    message: '방금 마감된 시간대예요',
  },
  POPUP_SOLD_OUT: { status: 409, action: A.SHOW_SOLD_OUT },
  ENTRY_NOT_STARTED: { status: 409, action: A.START_ENTRY_THEN_RESEND },
  // 자동 재시도하지 않는다. 화면 문구는 명세에 없다
  IDEMPOTENCY_KEY_REUSED: { status: 409, action: A.SHOW_FAILED },
  REQUEST_IN_PROGRESS: { status: 409, action: A.CONFIRM_RESULT },
  PAYLOAD_TOO_LARGE: { status: 413, action: A.IGNORE },

  // 기반시설 오류 (03-api 2절 제안). 보던 화면을 유지하고 변경 요청은 결과를 확인한다
  INTERNAL_ERROR: { status: 500, action: A.RETRY },
  UPSTREAM_ERROR: { status: 502, action: A.RETRY },
  SERVICE_BUSY: { status: 503, action: A.RETRY },
  GATEWAY_TIMEOUT: { status: 504, action: A.RETRY },
});

/** 모르는 code의 문구 (제안. 명세에 없음. 06-open-questions F) */
export const UNKNOWN_ERROR_MESSAGE = '처리하지 못했어요';

/**
 * @typedef {Object} ResolvedError
 * @property {string|null} code
 * @property {string} action ERROR_ACTION의 값
 * @property {string|null} message 화면에 보여줄 명세 문구. 없으면 null
 * @property {boolean} known 표에 있는 code인가
 */

/**
 * 받은 실패로 화면이 할 일을 고른다.
 * @param {unknown} error http.js의 ApiError
 * @param {{ inFlow?: boolean }} [options] 대기·예약 흐름 안에서 받았는가
 * @returns {ResolvedError}
 */
export const resolveError = (error, { inFlow = false } = {}) => {
  // 시간 초과와 네트워크 끊김은 에러 화면이 아니다 (CLAUDE.md 규칙 4)
  if (error?.kind === 'timeout' || error?.kind === 'network') {
    return {
      code: null,
      action: A.RETRY,
      message: null,
      known: true,
    };
  }
  const code = typeof error?.code === 'string' ? error.code : null;
  const entry = code ? ERROR_CODES[code] : undefined;
  if (entry) {
    return {
      code,
      action: entry.action,
      message: entry.message ?? null,
      known: true,
    };
  }
  // 앞단이 준 5xx는 본문이 없을 수 있다. HTTP 상태로 판단한다
  if (error?.kind === 'http' && error.status >= 500) {
    return {
      code,
      action: A.RETRY,
      message: null,
      known: code === null,
    };
  }
  if (import.meta.env.DEV) {
    console.warn('[errors] 표에 없는 응답', { code, status: error?.status, apiId: error?.apiId });
  }
  return {
    code,
    action: inFlow ? A.RECHECK_MY_STATUS : A.SHOW_FAILED,
    message: inFlow ? null : UNKNOWN_ERROR_MESSAGE,
    known: false,
  };
};
