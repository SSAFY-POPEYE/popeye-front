import { setupWorker } from 'msw/browser';
import { handlers } from './handlers.js';

export const worker = setupWorker(...handlers);

export function startWorker() {
  // 핸들러가 없는 요청은 건드리지 않고 실제 서버로 보낸다.
  // MSW 3.x의 옵션 이름은 onUnhandledFrame이다 (2.x는 onUnhandledRequest).
  return worker.start({ onUnhandledFrame: 'bypass' });
}
