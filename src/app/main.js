import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { getServerTime } from '@/shared/api/endpoints.js';
import { serverClock } from '@/shared/time/serverClock.js';
import App from './App.vue';
import { installErrorReporting } from './errorReporting.js';
import { router } from './router.js';
import { queryClient } from './queryClient.js';
import './styles.css';

// VITE_USE_MOCK=true일 때만 MSW를 불러온다. false면 빌드 결과에서도 실행되지 않는다.
async function startMocks() {
  if (import.meta.env.VITE_USE_MOCK !== 'true') return;
  const { startWorker } = await import('@/mocks/browser.js');
  await startWorker();
}

startMocks().finally(() => {
  const app = createApp(App);
  installErrorReporting({ app, router });
  app.use(createPinia()).use(router).use(VueQueryPlugin, { queryClient });
  // 앱을 시작할 때, 탭으로 돌아올 때, 연결이 돌아올 때 서버 시각을 맞춘다
  serverClock.startAutoSync(getServerTime);
  app.mount('#app');
});
