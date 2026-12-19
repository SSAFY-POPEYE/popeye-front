import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { createServerClock } from './serverClock.js';

const SERVER_TIME = '2026-12-20T13:59:50.000+09:00';
const SERVER_MS = Date.parse(SERVER_TIME);
const THREE_MINUTES = 3 * 60 * 1000;

// 손으로 움직이는 시계
const fakeClocks = (deviceStartMs) => {
  const clocks = { perf: 1000, device: deviceStartMs };
  return {
    clocks,
    perfNow: () => clocks.perf,
    deviceNow: () => clocks.device,
    advance(ms) {
      clocks.perf += ms;
      clocks.device += ms;
    },
  };
};

describe('serverClock', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('서버 시각을 받기 전에는 기기 시계를 쓴다', () => {
    const { perfNow, deviceNow } = fakeClocks(SERVER_MS + THREE_MINUTES);
    const clock = createServerClock({ perfNow, deviceNow });

    expect(clock.isSynced()).toBe(false);
    expect(clock.now()).toBe(SERVER_MS + THREE_MINUTES);
  });

  it('기기 시계가 3분 틀려도 남은 시간이 맞다', () => {
    const { perfNow, deviceNow, advance } = fakeClocks(SERVER_MS + THREE_MINUTES);
    const clock = createServerClock({ perfNow, deviceNow });
    const opensAt = Date.parse('2026-12-20T14:00:00+09:00');

    clock.observe(SERVER_TIME, perfNow(), perfNow());
    expect(clock.isSynced()).toBe(true);
    expect(opensAt - clock.now()).toBe(10_000);

    advance(4_000);
    expect(opensAt - clock.now()).toBe(6_000);
    // 기기 시계로 계산했다면 3분이 이미 지났다고 나온다
    expect(opensAt - deviceNow()).toBe(6_000 - THREE_MINUTES);
  });

  it('왕복 시간의 절반을 더한다', () => {
    const { perfNow, deviceNow, advance } = fakeClocks(0);
    const clock = createServerClock({ perfNow, deviceNow });

    const sentAt = perfNow();
    advance(400);
    clock.observe(SERVER_TIME, sentAt, perfNow());
    expect(clock.now()).toBe(SERVER_MS + 200);
  });

  it('다시 맞추면 값이 바뀐다', () => {
    const { perfNow, deviceNow, advance } = fakeClocks(0);
    const clock = createServerClock({ perfNow, deviceNow });

    clock.observe(SERVER_TIME, perfNow(), perfNow());
    advance(1_000);
    expect(clock.now()).toBe(SERVER_MS + 1_000);

    // 탭이 잠든 동안 단조 시계가 멈춰 있었다면 서버는 더 앞서 있다
    clock.observe('2026-12-20T14:00:30.000+09:00', perfNow(), perfNow());
    expect(clock.now()).toBe(Date.parse('2026-12-20T14:00:30.000+09:00'));
  });

  it('해석할 수 없는 시각은 버린다', () => {
    const { perfNow, deviceNow } = fakeClocks(123);
    const clock = createServerClock({ perfNow, deviceNow });

    clock.observe('not-a-time', perfNow(), perfNow());
    expect(clock.isSynced()).toBe(false);
    expect(clock.now()).toBe(123);
  });

  it('sync는 API-05 응답으로 맞추고, 왕복 시간의 절반을 더한다', async () => {
    const { perfNow, deviceNow, advance } = fakeClocks(0);
    const clock = createServerClock({ perfNow, deviceNow });
    const fetchServerTime = vi.fn(async () => {
      advance(100);
      return { code: 'SERVER_TIME', data: { serverTime: SERVER_TIME } };
    });

    await clock.sync(fetchServerTime);
    expect(fetchServerTime).toHaveBeenCalledTimes(1);
    expect(clock.now()).toBe(SERVER_MS + 50);
  });

  it('맞추는 중에 다시 부르면 요청을 겹쳐 보내지 않는다', async () => {
    const clock = createServerClock();
    const fetchServerTime = vi.fn(async () => ({ data: { serverTime: SERVER_TIME } }));

    const first = clock.sync(fetchServerTime);
    const second = clock.sync(fetchServerTime);
    expect(second).toBe(first);
    await first;
    expect(fetchServerTime).toHaveBeenCalledTimes(1);
  });

  it('API-05가 실패하면 조용히 다시 시도한다', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const clock = createServerClock();
    const fetchServerTime = vi.fn()
      .mockRejectedValueOnce({ kind: 'http', status: 503 })
      .mockRejectedValueOnce({ kind: 'timeout', status: null })
      .mockResolvedValueOnce({ data: { serverTime: SERVER_TIME } });

    const done = clock.sync(fetchServerTime);
    expect(clock.isSynced()).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000 + 2_000);
    await done;
    expect(fetchServerTime).toHaveBeenCalledTimes(3);
    expect(clock.isSynced()).toBe(true);
  });

  it('다시 보내지 않는 실패는 던지지 않고 넘긴다', async () => {
    const clock = createServerClock();
    const fetchServerTime = vi.fn().mockRejectedValue({ kind: 'http', status: 404 });

    await expect(clock.sync(fetchServerTime)).resolves.toBeUndefined();
    expect(clock.isSynced()).toBe(false);
  });
});
