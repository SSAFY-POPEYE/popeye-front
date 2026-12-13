// 숫자 상수는 여기에만 둔다 (CLAUDE.md 규칙 15). 서버가 값을 주면 서버 값을 쓴다.
// 재시도 간격 같은 나머지 값은 공통 기반(1단계)에서 테스트와 함께 추가한다.

/** 대기 현황(API-08) 조회 간격. 2초 고정 (ADR-029). 개선 후보 P3이 이 값을 바꾼다. */
export const QUEUE_POLL_INTERVAL_MS = 2_000;

/** 요청 시간 제한. 명세에 없어 임시로 10초 (docs/06-open-questions.md C-7). */
export const REQUEST_TIMEOUT_MS = 10_000;
