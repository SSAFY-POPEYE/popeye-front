// 숫자 상수는 여기에만 둔다 (CLAUDE.md 규칙 15). 서버가 값을 주면 서버 값을 쓴다.
// 값과 출처는 docs/04-resilience.md 13절의 표와 같다.

/** 대기 현황(API-08) 조회 간격. 2초 고정 (ADR-029). 개선 후보 P3이 이 값을 바꾼다. */
export const QUEUE_POLL_MS = 2_000;

/**
 * 줄 서기(API-07)로 방금 받은 내 상태를 대기 화면이 API-06 없이 쓰는 시간 (제안).
 * 오픈 순간에 요청 수를 두 배로 만들지 않으려는 것이다 (docs/04-resilience.md 6절).
 * 이보다 오래된 값이면 대기 화면에 들어올 때 API-06으로 다시 확인한다 (CLAUDE.md 규칙 10).
 */
export const MY_STATUS_REUSE_MS = 5_000;

/** 남은 시간(오픈까지, 예약 제한 시간)을 서버 시각으로 다시 계산하는 간격 (제안) */
export const CLOCK_TICK_MS = 1_000;

/** 실패한 뒤 다시 보내기까지 기다리는 시간. 1, 2, 4, 8초 (명세) */
export const RETRY_STEPS_MS = [1_000, 2_000, 4_000, 8_000];

/** RETRY_STEPS_MS를 다 쓴 뒤의 간격. 10초마다 (명세) */
export const RETRY_MAX_MS = 10_000;

/** 재시도 간격에 곱하는 지터의 최솟값. 0.8~1.2배 (제안. 명세에 크기가 없음) */
export const RETRY_JITTER_MIN = 0.8;

/** 재시도 간격에 곱하는 지터의 최댓값 */
export const RETRY_JITTER_MAX = 1.2;

/** 같은 작업이 이만큼 넘게 실패하면 FN-11 장애 안내를 얹는다 (명세) */
export const FAILURE_NOTICE_AFTER_MS = 30_000;

/** 요청 시간 제한. 명세에 없어 임시로 10초 (docs/06-open-questions.md C-7) */
export const REQUEST_TIMEOUT_MS = 10_000;

/** 예약 제한 시간. 표시용이고 판단은 서버가 한다 (정한 규칙) */
export const RESERVE_LIMIT_SEC = 300;

/** 남은 예약 시간이 이 값 이하가 되면 눈에 띄게 바꾼다 (명세) */
export const RESERVE_WARN_SEC = 60;

/** 차례가 온 뒤 입장할 수 있는 시간. 문구용이고 판단은 서버가 한다 (가정 A-4) */
export const ENTRY_GRACE_SEC = 180;

/** 목록 한 페이지의 항목 수 (제안) */
export const PAGE_SIZE = 20;

/** 남은 자리가 이 값 이하면 숫자를 강조한다 (제안) */
export const LOW_SEATS = 5;

/** 화면 오류 로그(API-18)의 message 최대 길이 (제안) */
export const CLIENT_ERROR_MESSAGE_MAX = 1_000;

/** 화면 오류 로그(API-18)의 stack 최대 길이 (제안) */
export const CLIENT_ERROR_STACK_MAX = 4_000;

/** 화면 오류 로그(API-18)의 pagePath 최대 길이 (제안) */
export const CLIENT_ERROR_PATH_MAX = 200;

/** 화면 오류 로그(API-18)의 appVersion 최대 길이 (제안) */
export const CLIENT_ERROR_VERSION_MAX = 100;

/** 관리자 리포트의 AI 해석이 끝났는지 다시 조회하는 간격 (제안. 임시 계약, 06-open-questions C-2) */
export const ADMIN_REPORT_POLL_MS = 3_000;

/** 관리자 리포트 한 개의 최대 구간(분). 화면 검사용이고 판단은 서버가 한다 (제안, A-11) */
export const ADMIN_REPORT_MAX_MINUTES = 60;

/**
 * 팝업 하나에 넣을 수 있는 방문 시간대 수. "한 번에 만들기"의 상한이다 (FN-13).
 * 서버가 1~500개로 검사한다 (백엔드 PopupCreateValidation). 최종 판단은 서버가 한다
 */
export const TIME_SLOT_MAX = 500;

/** "한 번에 만들기"에서 고를 수 있는 시간대 간격(분) (12-22 서산 확인). 첫 값을 처음에 골라 둔다 */
export const TIME_SLOT_INTERVAL_MINUTES = [30, 60, 90, 120];
