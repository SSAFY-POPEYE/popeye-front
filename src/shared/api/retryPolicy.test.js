import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  REQUEST_TYPE,
  isRetryable,
  isRetryableFor,
  retryDelayMs,
  retryUntilDone,
  shouldRetryQuery,
} from './retryPolicy.js';

const httpError = (status, extra = {}) => ({ kind: 'http', status, ...extra });
const TIMEOUT = { kind: 'timeout', status: null };
const NETWORK = { kind: 'network', status: null };
const middle = () => 0.5; // 지터 1.0배

describe('retryDelayMs', () => {
  it('1, 2, 4, 8초 뒤, 그다음 10초마다 기다린다', () => {
    const delays = [0, 1, 2, 3, 4, 5, 20].map((attempt) => retryDelayMs(attempt, NETWORK, middle));
    expect(delays).toEqual([1000, 2000, 4000, 8000, 10000, 10000, 10000]);
  });

  it('Retry-After가 있으면 그 값이 먼저다', () => {
    expect(retryDelayMs(0, httpError(503, { retryAfterMs: 5000 }), middle)).toBe(5000);
    expect(retryDelayMs(4, httpError(503, { retryAfterMs: 0 }), middle)).toBe(0);
  });

  it('Retry-After가 null이면 기본 간격을 쓴다', () => {
    expect(retryDelayMs(1, httpError(503, { retryAfterMs: null }), middle)).toBe(2000);
  });

  it('지터는 0.8~1.2배 안이다', () => {
    expect(retryDelayMs(0, NETWORK, () => 0)).toBe(800);
    // 밀리초로 반올림하므로 위쪽 끝은 1200까지 나올 수 있다
    expect(retryDelayMs(0, NETWORK, () => 0.999999)).toBeLessThanOrEqual(1200);
    Array.from({ length: 200 }).forEach(() => {
      const delay = retryDelayMs(4, NETWORK);
      expect(delay).toBeGreaterThanOrEqual(8000);
      expect(delay).toBeLessThanOrEqual(12000);
    });
  });
});

describe('isRetryable', () => {
  it('502·503·504·시간 초과·네트워크 끊김만 다시 보낸다', () => {
    [httpError(502), httpError(503), httpError(504), TIMEOUT, NETWORK].forEach((error) => {
      expect(isRetryable(error)).toBe(true);
    });
  });

  it('4xx와 500은 다시 보내지 않는다', () => {
    [400, 401, 403, 404, 409, 413, 429, 500].forEach((status) => {
      expect(isRetryable(httpError(status))).toBe(false);
    });
  });

  it('ApiError가 아니면 다시 보내지 않는다', () => {
    expect(isRetryable(new TypeError('boom'))).toBe(false);
    expect(isRetryable(undefined)).toBe(false);
  });
});

describe('isRetryableFor', () => {
  it('화면 조회와 오류 로그는 자동으로 다시 보내지 않는다', () => {
    [REQUEST_TYPE.SCREEN_QUERY, REQUEST_TYPE.CLIENT_LOG].forEach((type) => {
      expect(isRetryableFor(type, httpError(503))).toBe(false);
      expect(isRetryableFor(type, TIMEOUT)).toBe(false);
    });
  });

  it('흐름 조회와 같은 결과를 주는 변경은 500도 다시 보낸다', () => {
    [REQUEST_TYPE.FLOW_QUERY, REQUEST_TYPE.SAME_RESULT_CHANGE].forEach((type) => {
      expect(isRetryableFor(type, httpError(500))).toBe(true);
      expect(isRetryableFor(type, httpError(504))).toBe(true);
      expect(isRetryableFor(type, TIMEOUT)).toBe(true);
      expect(isRetryableFor(type, httpError(404))).toBe(false);
    });
  });

  it('키가 필요한 변경과 회원가입은 503만 자동으로 다시 보낸다', () => {
    [REQUEST_TYPE.KEYED_CHANGE, REQUEST_TYPE.SIGNUP].forEach((type) => {
      expect(isRetryableFor(type, httpError(503))).toBe(true);
      [httpError(502), httpError(504), httpError(500), TIMEOUT, NETWORK].forEach((error) => {
        expect(isRetryableFor(type, error)).toBe(false);
      });
    });
  });

  it('모르는 종류는 다시 보내지 않는다', () => {
    expect(isRetryableFor('unknown', httpError(503))).toBe(false);
  });
});

describe('shouldRetryQuery (vue-query 기본값)', () => {
  it('흐름 조회만 다시 조회한다', () => {
    const flow = httpError(503, { requestType: REQUEST_TYPE.FLOW_QUERY });
    const screen = httpError(503, { requestType: REQUEST_TYPE.SCREEN_QUERY });
    expect(shouldRetryQuery(0, flow)).toBe(true);
    expect(shouldRetryQuery(30, flow)).toBe(true);
    expect(shouldRetryQuery(0, screen)).toBe(false);
    expect(shouldRetryQuery(0, new Error('boom'))).toBe(false);
  });
});

describe('retryUntilDone', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('첫 시도는 기다리지 않고, 실패하면 정해진 간격으로 다시 부른다', async () => {
    const task = vi.fn()
      .mockRejectedValueOnce(httpError(503))
      .mockRejectedValueOnce(httpError(503))
      .mockResolvedValueOnce('ok');
    const result = retryUntilDone(task, { shouldRetry: isRetryable, events: new EventTarget() });

    expect(task).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(task).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(task).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect(task).toHaveBeenCalledTimes(3);
    await expect(result).resolves.toBe('ok');
    expect(task.mock.calls.map(([attempt]) => attempt)).toEqual([0, 1, 2]);
  });

  it('다시 보내지 않는 실패는 바로 던진다', async () => {
    const task = vi.fn().mockRejectedValue(httpError(409));
    await expect(retryUntilDone(task, { shouldRetry: isRetryable }))
      .rejects.toEqual(httpError(409));
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('연결이 돌아오면(online) 기다리지 않고 바로 다시 시도한다', async () => {
    const events = new EventTarget();
    const task = vi.fn().mockRejectedValueOnce(NETWORK).mockResolvedValueOnce('ok');
    const result = retryUntilDone(task, { shouldRetry: isRetryable, events });

    await vi.advanceTimersByTimeAsync(10);
    expect(task).toHaveBeenCalledTimes(1);
    events.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(task).toHaveBeenCalledTimes(2);
    await expect(result).resolves.toBe('ok');
  });

  it('abort가 오면 기다리던 재시도를 멈춘다', async () => {
    const controller = new AbortController();
    const task = vi.fn().mockRejectedValue(TIMEOUT);
    const onRetry = vi.fn();
    const result = retryUntilDone(task, {
      shouldRetry: isRetryable,
      signal: controller.signal,
      onRetry,
      events: new EventTarget(),
    });
    const settled = expect(result).rejects.toThrow();

    await vi.advanceTimersByTimeAsync(1000);
    expect(task).toHaveBeenCalledTimes(2);
    controller.abort();
    await settled;
    await vi.advanceTimersByTimeAsync(60000);
    expect(task).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it('Retry-After 만큼 기다린다', async () => {
    const task = vi.fn()
      .mockRejectedValueOnce(httpError(503, { retryAfterMs: 5000 }))
      .mockResolvedValueOnce('ok');
    const result = retryUntilDone(task, { shouldRetry: isRetryable, events: new EventTarget() });

    await vi.advanceTimersByTimeAsync(4999);
    expect(task).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toBe('ok');
  });
});
