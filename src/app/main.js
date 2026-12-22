import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { getServerTime } from '@/shared/api/endpoints.js';
import { serverClock } from '@/shared/time/serverClock.js';
import App from './App.vue';
import { installAuth } from './authGuard.js';
import { installErrorReporting } from './errorReporting.js';
import { router } from './router.js';
import { queryClient } from './queryClient.js';
import fontsHref from './fonts.css?url';
import './styles.css';

// VITE_USE_MOCK=true일 때만 MSW를 불러온다. false면 빌드 결과에서도 실행되지 않는다.
const startMocks = async () => {
  if (import.meta.env.VITE_USE_MOCK !== 'true') return;
  const { startWorker } = await import('@/mocks/browser.js');
  await startWorker();
};

// 글꼴은 꾸밈이다. import()로 부르면 받지 못했을 때 화면 오류 안내(vite:preloadError)가 뜨므로 <link>로 붙인다
const connectFonts = () => {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = fontsHref;
  document.head.append(link);
};

startMocks().finally(() => {
  const app = createApp(App);
  installErrorReporting({ app, router });
  const pinia = createPinia();
  app.use(pinia);
  // 라우터를 설치하면 첫 화면으로 이동하므로, 그 전에 로그인 가드를 건다
  installAuth({ router, queryClient, pinia });
  app.use(router).use(VueQueryPlugin, { queryClient });
  // 앱을 시작할 때, 탭으로 돌아올 때, 연결이 돌아올 때 서버 시각을 맞춘다
  serverClock.startAutoSync(getServerTime);
  app.mount('#app');
  connectFonts();
});
