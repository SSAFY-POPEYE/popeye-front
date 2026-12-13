import { QueryClient } from '@tanstack/vue-query';

// vue-query의 기본 재시도를 그대로 쓰지 않는다 (CLAUDE.md 규칙 12).
// 1단계에서 retry와 retryDelay를 shared/api/retryPolicy.js의 함수로 바꾼다. 그때까지는 끈다.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
    mutations: { retry: false },
  },
});
