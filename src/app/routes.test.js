import { describe, expect, it } from 'vitest';
import { routes } from './routes.js';

// docs/02-screens.md 1절의 화면 목록
const SCREEN_PATHS = [
  '/',
  '/popups/:popupId',
  '/signup',
  '/login',
  '/popups/:popupId/queue',
  '/popups/:popupId/reserve',
  '/reservations/:reservationId/complete',
  '/my',
  '/host/popups',
  '/host/popups/new',
  '/host/popups/:popupId',
  '/admin/reports',
  '/admin/reports/:reportId',
];

describe('routes', () => {
  const paths = routes.map((route) => route.path);

  it('화면 13개의 경로가 모두 있다', () => {
    expect(SCREEN_PATHS).toHaveLength(13);
    SCREEN_PATHS.forEach((path) => {
      expect(paths).toContain(path);
    });
  });

  it('/host/popups/new를 /host/popups/:popupId보다 먼저 선언한다', () => {
    expect(paths.indexOf('/host/popups/new')).toBeLessThan(paths.indexOf('/host/popups/:popupId'));
  });

  it('모든 화면을 지연 로딩한다', () => {
    routes.forEach((route) => {
      expect(typeof route.component).toBe('function');
    });
  });

  it('이름이 겹치지 않는다', () => {
    const names = routes.map((route) => route.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('없는 경로를 받는 라우트가 마지막에 있다', () => {
    expect(routes.at(-1).name).toBe('not-found');
  });
});
