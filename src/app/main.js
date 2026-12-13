import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { VueQueryPlugin } from '@tanstack/vue-query';
import App from './App.vue';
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
  createApp(App).use(createPinia()).use(router).use(VueQueryPlugin, { queryClient }).mount('#app');
});
