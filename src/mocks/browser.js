import { setupWorker } from 'msw/browser';
import { allHandlers, handlers, setMockClockOffset } from './handlers.js';
import { selectScenario } from './scenarios.js';

export const startWorker = async () => {
  const scenario = selectScenario();
  setMockClockOffset(scenario?.serverOffsetMs ?? 0);
  scenario?.setup?.();
  // 시나리오 핸들러를 앞에 둔다. 앞에 있는 핸들러가 먼저 답한다.
  // 시나리오가 있으면 실제 서버에 붙인 API도 MSW가 답한다 (handlers.js의 allHandlers).
  const base = scenario ? allHandlers : handlers;
  const worker = setupWorker(...(scenario?.handlers ?? []), ...base);
  // 핸들러가 없는 요청은 건드리지 않고 실제 서버로 보낸다.
  // MSW 3.x의 옵션 이름은 onUnhandledFrame이다 (2.x는 onUnhandledRequest).
  await worker.start({ onUnhandledFrame: 'bypass' });
  if (scenario) {
    console.info(`[MSW] 시나리오 "${scenario.name}": ${scenario.description}. 끄려면 ?mock=off`);
  }
};
