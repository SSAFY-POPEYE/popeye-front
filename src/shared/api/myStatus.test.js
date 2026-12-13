import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { routes } from '@/app/routes.js';
import {
  FIXTURE_POPUP_ID,
  FIXTURE_RESERVATION_ID,
  MY_STATUS_BODIES,
} from '@/mocks/fixtures/responses.js';
import { MY_STATUS, resolveMyStatus } from './myStatus.js';

// docs/02-screens.md 3절의 표 그대로
const SPEC_STATUSES = [
  'NOT_QUEUED',
  'QUEUE_WAITING',
  'QUEUE_READY',
  'TURN_MISSED',
  'ENTRY_GRANTED',
  'ENTRY_EXPIRED',
  'RESERVATION_CONFIRMED',
];

const routeNames = routes.map((route) => route.name);

describe('resolveMyStatus', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('API-06의 code 7개에 모두 화면이 있다', () => {
    expect(Object.keys(MY_STATUS).sort()).toEqual([...SPEC_STATUSES].sort());
    SPEC_STATUSES.forEach((code) => {
      const resolved = resolveMyStatus(MY_STATUS_BODIES[code], FIXTURE_POPUP_ID);
      expect(resolved.known, code).toBe(true);
      expect(routeNames, code).toContain(resolved.location.name);
    });
  });

  it('상태마다 명세의 화면으로 보낸다', () => {
    const screenOf = (code) => resolveMyStatus(MY_STATUS_BODIES[code], FIXTURE_POPUP_ID);
    const popupParams = { popupId: FIXTURE_POPUP_ID };

    expect(screenOf('NOT_QUEUED').location).toEqual({ name: 'popup-detail', params: popupParams });
    expect(screenOf('QUEUE_WAITING').location).toEqual({ name: 'queue', params: popupParams });
    expect(screenOf('QUEUE_READY')).toMatchObject({ enter: true, location: { name: 'queue' } });
    expect(screenOf('TURN_MISSED')).toMatchObject({
      enter: false,
      notice: 'TURN_MISSED',
      location: { name: 'queue' },
    });
    expect(screenOf('ENTRY_GRANTED').location).toEqual({ name: 'reserve', params: popupParams });
    expect(screenOf('ENTRY_EXPIRED')).toMatchObject({
      notice: 'ENTRY_EXPIRED',
      location: { name: 'popup-detail', params: popupParams },
    });
    expect(screenOf('RESERVATION_CONFIRMED').location).toEqual({
      name: 'reservation-complete',
      params: { reservationId: FIXTURE_RESERVATION_ID },
    });
  });

  it('모르는 code에도 기본 처리가 있다 (팝업 상세)', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const resolved = resolveMyStatus({ code: 'QUEUE_PAUSED', data: {} }, FIXTURE_POPUP_ID);

    expect(resolved).toEqual({
      code: 'QUEUE_PAUSED',
      known: false,
      enter: false,
      notice: null,
      location: { name: 'popup-detail', params: { popupId: FIXTURE_POPUP_ID } },
    });
    expect(resolveMyStatus(null, FIXTURE_POPUP_ID).location.name).toBe('popup-detail');
  });

  it('예약 ID가 빠진 RESERVATION_CONFIRMED는 data를 믿지 않는다', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const body = { code: 'RESERVATION_CONFIRMED', data: { reservationId: null } };

    expect(resolveMyStatus(body, FIXTURE_POPUP_ID)).toMatchObject({
      known: false,
      location: { name: 'popup-detail' },
    });
  });
});
