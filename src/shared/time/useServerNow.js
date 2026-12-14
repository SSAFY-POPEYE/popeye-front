import {
  getCurrentScope,
  onScopeDispose,
  readonly,
  ref,
} from 'vue';
import { getServerTime } from '@/shared/api/endpoints.js';
import { CLOCK_TICK_MS } from '@/shared/config.js';
import { serverClock } from './serverClock.js';

/**
 * 지금의 서버 시각(밀리초). CLOCK_TICK_MS마다 serverClock.now()를 다시 읽는다.
 * 남은 시간은 숫자를 1씩 줄이지 않고 "종료 시각 - 이 값"으로 매번 다시 계산한다
 * (docs/04-resilience.md 5절).
 * 탭으로 돌아오면 바로 한 번 읽고, 서버 시각을 다시 맞추는 일이 끝나면 또 읽는다.
 * 탭이 가려진 동안 타이머가 늦어지거나 서버 시각이 달라졌어도 돌아오는 즉시 맞춰진다.
 * @returns {Readonly<import('vue').Ref<number>>}
 */
export const useServerNow = () => {
  const now = ref(serverClock.now());
  const tick = () => {
    now.value = serverClock.now();
  };
  const onVisibilityChange = () => {
    if (document.visibilityState !== 'visible') return;
    tick();
    // app/main.js의 startAutoSync가 이미 맞추는 중이면 sync는 그 작업을 돌려준다 (요청이 늘지 않는다)
    serverClock.sync(getServerTime).then(tick);
  };

  const timer = setInterval(tick, CLOCK_TICK_MS);
  document.addEventListener('visibilitychange', onVisibilityChange);
  if (getCurrentScope()) {
    onScopeDispose(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    });
  }
  return readonly(now);
};
