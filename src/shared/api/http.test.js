import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  BUSY_HTML,
  FIXTURE_POPUP_ID,
  SUCCESS,
  errorBody,
} from '@/mocks/fixtures/responses.js';
import { REQUEST_TIMEOUT_MS } from '@/shared/config.js';
import { serverClock } from '@/shared/time/serverClock.js';
import {
  ApiError,
  configureHttp,
  parseRetryAfter,
} from './http.js';
import {
  createHostPopup,
  getMyStatus,
  getPopups,
  getQueueStatus,
  issueTicket,
  reportClientError,
  reserve,
} from './endpoints.js';
import { REQUEST_TYPE } from './retryPolicy.js';

const jsonResponse = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', ...headers },
});

// 진짜 fetch처럼 signal이 abort되면 AbortError로 실패하고, 그 전에는 끝나지 않는다
const hangingFetch = (url, init) => new Promise((resolve, reject) => {
  init.signal.addEventListener('abort', () => {
    reject(new DOMException('The operation was aborted.', 'AbortError'));
  });
});

let fetchMock;
const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1);
  return { url, init };
};

beforeEach(() => {
  fetchMock = vi.fn(async () => jsonResponse(SUCCESS['API-06'].body));
  vi.stubGlobal('fetch', fetchMock);
  configureHttp({ getAccessToken: () => 'token-1', getEntryToken: () => 'entry-1' });
});

afterEach(() => {
  configureHttp({ getAccessToken: () => null, getEntryToken: () => null });
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('성공 응답', () => {
  it('{ status, code, data }를 돌려주고 201과 200을 구분한다', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(SUCCESS['API-07'].body, 201));
    const result = await issueTicket(FIXTURE_POPUP_ID);

    expect(result.status).toBe(201);
    expect(result.code).toBe('QUEUE_WAITING');
    expect(result.data.ticket.number).toBe(3120);
  });

  it('응답의 serverTime을 서버 시계에 알린다', async () => {
    const observe = vi.spyOn(serverClock, 'observe');
    fetchMock.mockResolvedValueOnce(jsonResponse(SUCCESS['API-07'].body, 201));
    await issueTicket(FIXTURE_POPUP_ID);

    expect(observe).toHaveBeenCalledTimes(1);
    expect(observe.mock.calls[0][0]).toBe(SUCCESS['API-07'].body.data.serverTime);
  });

  it('본문이 비어 있는 2xx도 해석 오류 없이 돌려준다', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 202 }));
    await expect(reportClientError({})).resolves.toEqual({ status: 202, code: null, data: null });
  });
});

describe('실패 응답', () => {
  it('HTML 본문의 503에서 해석 오류 없이 code null인 ApiError를 던진다', async () => {
    fetchMock.mockResolvedValueOnce(new Response(BUSY_HTML, {
      status: 503,
      headers: { 'Content-Type': 'text/html' },
    }));
    const error = await getMyStatus(FIXTURE_POPUP_ID).catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      kind: 'http',
      status: 503,
      code: null,
      message: null,
      fieldErrors: [],
      retryAfterMs: null,
      apiId: 'API-06',
      requestType: REQUEST_TYPE.FLOW_QUERY,
    });
  });

  it('빈 본문의 502도 code null이다', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 502 }));
    await expect(getMyStatus(FIXTURE_POPUP_ID)).rejects.toMatchObject({
      kind: 'http',
      status: 502,
      code: null,
    });
  });

  it('JSON 오류 응답의 code, message, fieldErrors를 그대로 싣는다', async () => {
    const fieldErrors = [{ field: 'timeSlots[0].endsAt', reason: '시작 시각보다 늦어야 해요.' }];
    fetchMock.mockResolvedValueOnce(jsonResponse(
      errorBody('VALIDATION_FAILED', { message: '입력한 내용을 확인해 주세요.', fieldErrors }),
      400,
    ));
    await expect(createHostPopup({}, { idempotencyKey: 'key-1' })).rejects.toMatchObject({
      kind: 'http',
      status: 400,
      code: 'VALIDATION_FAILED',
      message: '입력한 내용을 확인해 주세요.',
      fieldErrors,
      requestType: REQUEST_TYPE.KEYED_CHANGE,
    });
  });

  it('Retry-After(초)를 밀리초로 싣는다', async () => {
    fetchMock.mockResolvedValueOnce(new Response(BUSY_HTML, {
      status: 503,
      headers: { 'Retry-After': '7' },
    }));
    await expect(getMyStatus(FIXTURE_POPUP_ID)).rejects.toMatchObject({ retryAfterMs: 7000 });
  });

  it('시간 초과와 네트워크 끊김을 구분한다', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementationOnce(hangingFetch);
    const timedOut = getMyStatus(FIXTURE_POPUP_ID).catch((e) => e);
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    expect(await timedOut).toMatchObject({ kind: 'timeout', status: null, apiId: 'API-06' });

    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(getMyStatus(FIXTURE_POPUP_ID)).rejects.toMatchObject({
      kind: 'network',
      status: null,
    });
  });

  it('시간 제한 전에 응답이 오면 시간 초과가 아니다', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => {
      setTimeout(() => resolve(jsonResponse(SUCCESS['API-06'].body)), REQUEST_TIMEOUT_MS - 1);
    }));
    const result = getMyStatus(FIXTURE_POPUP_ID);
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    await expect(result).resolves.toMatchObject({ code: 'QUEUE_WAITING' });
  });

  it('사용자가 멈추면 ApiError가 아니라 AbortError를 던진다', async () => {
    fetchMock.mockImplementationOnce(hangingFetch);
    const controller = new AbortController();
    const pending = getMyStatus(FIXTURE_POPUP_ID, { signal: controller.signal }).catch((e) => e);
    controller.abort();
    const error = await pending;

    expect(error).not.toBeInstanceOf(ApiError);
    expect(error.name).toBe('AbortError');
  });
});

describe('헤더', () => {
  it('Authorization은 로그인이 필요한 API에만 붙는다', async () => {
    await getMyStatus(FIXTURE_POPUP_ID);
    expect(lastCall().init.headers).toEqual({ Authorization: 'Bearer token-1' });

    fetchMock.mockResolvedValueOnce(jsonResponse(SUCCESS['API-03'].body));
    await getPopups();
    expect(lastCall().init.headers).toBeUndefined();
  });

  it('토큰이 없으면 Authorization을 붙이지 않는다', async () => {
    configureHttp({ getAccessToken: () => null });
    await getMyStatus(FIXTURE_POPUP_ID);
    expect(lastCall().init.headers).toBeUndefined();
  });

  it('API-08에는 헤더, 쿠키, 쿼리를 하나도 붙이지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(SUCCESS['API-08'].body));
    await getQueueStatus(FIXTURE_POPUP_ID);
    const { url, init } = lastCall();

    expect(url).toBe(`/api/popups/${FIXTURE_POPUP_ID}/queue/status`);
    expect(init.headers).toBeUndefined();
    expect(init.credentials).toBe('omit');
    expect(init.body).toBeUndefined();
    expect(init.method).toBe('GET');
  });

  it('Idempotency-Key와 X-Entry-Token을 그대로 싣는다', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(SUCCESS['API-12'].body, 201));
    await reserve(FIXTURE_POPUP_ID, { slotId: '701', idempotencyKey: 'key-abc' });
    const { url, init } = lastCall();

    expect(url).toBe(`/api/popups/${FIXTURE_POPUP_ID}/reservations`);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-1',
      'X-Entry-Token': 'entry-1',
      'Idempotency-Key': 'key-abc',
    });
    expect(JSON.parse(init.body)).toEqual({ slotId: '701' });
  });

  it('팝업 등록은 Idempotency-Key를 싣고 X-Entry-Token은 싣지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(SUCCESS['API-15'].body, 201));
    await createHostPopup({ name: 'x' }, { idempotencyKey: 'key-host' });

    expect(lastCall().init.headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-1',
      'Idempotency-Key': 'key-host',
    });
  });

  it('API-18에는 인증 헤더를 붙이지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(SUCCESS['API-18'].body, 202));
    await reportClientError({ eventId: 'e-1' });
    const { init } = lastCall();

    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(init.keepalive).toBe(true);
  });

  it('처음 줄 서기는 빈 본문, 다시 줄 서기는 이전 ticketId를 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(SUCCESS['API-07'].body, 201));
    await issueTicket(FIXTURE_POPUP_ID);
    expect(JSON.parse(lastCall().init.body)).toEqual({});

    fetchMock.mockResolvedValue(jsonResponse(SUCCESS['API-07'].body, 201));
    await issueTicket(FIXTURE_POPUP_ID, { requeueFromTicketId: 'ticket-9001' });
    expect(JSON.parse(lastCall().init.body)).toEqual({ requeueFromTicketId: 'ticket-9001' });
  });
});

describe('parseRetryAfter', () => {
  const now = Date.parse('2026-12-20T05:00:00Z');

  it('초 단위 숫자를 해석한다', () => {
    expect(parseRetryAfter('0', now)).toBe(0);
    expect(parseRetryAfter(' 12 ', now)).toBe(12000);
  });

  it('HTTP 날짜를 서버 시각 기준의 남은 시간으로 해석한다', () => {
    expect(parseRetryAfter('Sun, 20 Dec 2026 05:00:10 GMT', now)).toBe(10000);
    expect(parseRetryAfter('Sun, 20 Dec 2026 04:59:00 GMT', now)).toBe(0);
  });

  it('없거나 해석할 수 없으면 null이다', () => {
    expect(parseRetryAfter(null, now)).toBeNull();
    expect(parseRetryAfter('', now)).toBeNull();
    expect(parseRetryAfter('soon', now)).toBeNull();
    expect(parseRetryAfter('1.5', now)).toBeNull();
  });
});
