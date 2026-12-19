import { QueryClient } from '@tanstack/vue-query';
import { retryDelayMs, shouldRetryQuery } from '@/shared/api/retryPolicy.js';

// vue-query의 기본 재시도(3회, 지수 간격)를 그대로 쓰지 않는다 (CLAUDE.md 규칙 12).
// 조회: 흐름 조회(API-05, 06, 08, 11)만 retryPolicy의 간격으로 횟수 제한 없이 다시 조회한다.
//       화면 조회는 다시 조회하지 않고 화면이 "불러오지 못했어요"와 다시 시도 버튼을 보여준다.
// 변경: 자동 재시도하지 않는다. 기능마다 retryUntilDone으로 직접 돌린다 (키, 결과 확인 규칙이 달라서).
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: shouldRetryQuery,
      retryDelay: retryDelayMs,
    },
    mutations: { retry: false },
  },
});
