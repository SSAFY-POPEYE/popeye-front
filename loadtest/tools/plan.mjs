/* global AbortSignal, console, fetch */
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  QUEUE_POLL_MS,
  REQUEST_TIMEOUT_MS,
  RETRY_JITTER_MAX,
  RETRY_JITTER_MIN,
  RETRY_MAX_MS,
  RETRY_STEPS_MS,
} from '../../src/shared/config.js';

// 조정 PC에서 실행마다 한 번 돌린다. 시험 팝업을 만들고(API-15), 계정을 PC별로 나누고,
// 시작 시각을 고정한다. 나온 data/<실행 이름>/pc-N 폴더를 각 PC에 복사한다.
//
// node loadtest/tools/plan.mjs --run p4 --target https://<주소> --accounts <계정 파일>
//   --users 40000 --pcs 8 --start 15:30 [--capacity 2000] [--batch 150] [--max-min 10]

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOUR_MS = 3_600_000;
const SEOUL_OFFSET_MS = 9 * HOUR_MS;

/** 줄 서기를 이 시간에 걸쳐 보낸다 (docs/07-plan.md 5절) */
const RAMP_MS = 10_000;
/** 시간대를 고르는 시간 (가정, docs/06-open-questions.md D-9) */
const THINK_MIN_MS = 5_000;
const THINK_MAX_MS = 15_000;
/** 시험 팝업. 시간대 하나의 정원은 백엔드가 10,000까지만 받는다 */
const SLOT_COUNT = 5;
const SLOT_CAPACITY = 10_000;
const FIRST_SLOT_HOUR = 10;
/** 예약 오픈은 시작보다 조금 앞에 둔다. 첫 요청이 QUEUE_NOT_OPEN을 받지 않게 한다 */
const OPEN_BEFORE_MS = 5_000;
/** 계획을 만들고 PC 8대에 복사해 실행할 최소 시간 */
const MIN_LEAD_MS = 60_000;

const fail = (message) => {
  console.error(`중단: ${message}`);
  process.exit(1);
};

const readOptions = () => {
  const { values } = parseArgs({
    options: {
      run: { type: 'string' },
      target: { type: 'string' },
      accounts: { type: 'string' },
      users: { type: 'string' },
      pcs: { type: 'string' },
      start: { type: 'string' },
      capacity: { type: 'string', default: '2000' },
      batch: { type: 'string', default: '150' },
      'max-min': { type: 'string', default: '10' },
    },
  });
  ['run', 'target', 'accounts', 'users', 'pcs', 'start'].forEach((name) => {
    if (!values[name]) fail(`--${name} 값이 필요하다`);
  });
  if (!/^[\w-]{1,40}$/.test(values.run)) fail('--run은 영문, 숫자, -, _만 쓴다');
  if (!/^https?:\/\/[^/]+$/.test(values.target)) {
    fail('--target은 https://주소 까지만 적는다 (/api와 끝의 /는 뺀다)');
  }
  const integer = (name) => {
    const value = Number(values[name]);
    if (!Number.isInteger(value) || value < 1) fail(`--${name}은 1 이상의 정수다`);
    return value;
  };
  return {
    ...values,
    users: integer('users'),
    pcs: integer('pcs'),
    capacity: integer('capacity'),
    batch: integer('batch'),
    maxMs: integer('max-min') * 60_000,
  };
};

/** 한국 날짜와 시각을 +09:00이 붙은 문자열로 */
const toSeoulIso = (ms) => `${new Date(ms + SEOUL_OFFSET_MS).toISOString().slice(0, 19)}+09:00`;
const toSeoulDate = (ms) => toSeoulIso(ms).slice(0, 10);

/** '15:30' 또는 '15:30:00'은 오늘(한국 날짜)의 시각이다 */
const parseStart = (text, serverNowMs) => {
  const time = /^\d{2}:\d{2}$/.test(text) ? `${text}:00` : text;
  const startMs = /^\d{2}:\d{2}:\d{2}$/.test(time)
    ? Date.parse(`${toSeoulDate(serverNowMs)}T${time}+09:00`)
    : NaN;
  if (Number.isNaN(startMs)) fail('--start는 15:30 처럼 한국 시각으로 적는다');
  if (startMs < serverNowMs + MIN_LEAD_MS) fail('--start는 지금부터 1분 뒤여야 한다');
  return startMs;
};

const readServerNow = async (target) => {
  const response = await fetch(`${target}/api/server-time`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  }).catch((error) => fail(`서버에 닿지 않는다 (${error.cause?.code ?? error.name})`));
  const body = await response.json().catch(() => null);
  const ms = Date.parse(body?.data?.serverTime);
  if (Number.isNaN(ms)) fail(`서버 시각을 읽지 못했다 (HTTP ${response.status})`);
  return ms;
};

const expiresMsOf = (token) => {
  try {
    const { exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return Number.isFinite(exp) ? exp * 1000 : 0;
  } catch {
    return 0;
  }
};

/** 백엔드 loadtest.py prepare가 만든 파일. 여러 개면 쉼표로 잇는다 */
const readAccounts = (paths, needed) => {
  const all = paths.split(',').flatMap((path) => JSON.parse(readFileSync(path.trim(), 'utf8')));
  if (all.length < needed) fail(`계정이 모자란다 (${all.length}개, 필요한 수 ${needed}개)`);
  const accounts = all.slice(0, needed).map(({ memberId, accessToken }) => ({
    memberId: String(memberId),
    accessToken,
  }));
  if (new Set(accounts.map(({ memberId }) => memberId)).size !== needed) {
    fail('같은 회원이 두 번 들어 있다');
  }
  return accounts;
};

/** 실행 이름과 시작 시각이 같으면 같은 키다. 시간 초과 뒤 같은 명령을 다시 돌려도 팝업은 하나다 */
const idempotencyKeyOf = (text) => {
  const hex = createHash('sha256').update(text).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
};

const createPopup = async ({ target, run }, startMs, token) => {
  const date = toSeoulDate(startMs + 24 * HOUR_MS);
  const firstSlotMs = Date.parse(`${date}T00:00:00+09:00`) + FIRST_SLOT_HOUR * HOUR_MS;
  const body = {
    name: `LT-${run}`,
    location: '부하 테스트',
    description: '부하 테스트용 팝업이에요. 예약하지 마세요.',
    operationStartDate: date,
    operationEndDate: date,
    bookingOpensAt: toSeoulIso(startMs - OPEN_BEFORE_MS),
    maxCompanions: 0,
    timeSlots: Array.from({ length: SLOT_COUNT }, (unused, index) => ({
      startsAt: toSeoulIso(firstSlotMs + index * HOUR_MS),
      endsAt: toSeoulIso(firstSlotMs + (index + 1) * HOUR_MS),
      capacity: SLOT_CAPACITY,
    })),
  };
  const response = await fetch(`${target}/api/host/popups`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKeyOf(`${target}|${run}|${startMs}`),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  }).catch((error) => fail(`팝업 등록의 답을 받지 못했다 (${error.name}). 같은 명령을 다시 돌린다`));
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.data?.popupId) {
    fail(`팝업 등록 실패 (HTTP ${response.status} ${result?.code ?? ''}) `
      + `${JSON.stringify(result?.fieldErrors ?? [])}`);
  }
  return String(result.data.popupId);
};

/** 입장 자리와 부르는 속도로 전원이 끝나는 시간을 어림한다 */
const estimateMs = ({ users, capacity, batch }) => {
  const holdSeconds = (THINK_MIN_MS + THINK_MAX_MS) / 2 / 1000 + QUEUE_POLL_MS / 1000 + 1;
  const perSecond = Math.min(batch, capacity / holdSeconds);
  return { perSecond, totalMs: RAMP_MS + (users / perSecond + holdSeconds) * 1000 };
};

const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value));

const main = async () => {
  const options = readOptions();
  const {
    run,
    target,
    users,
    pcs,
    maxMs,
  } = options;
  const directory = join(ROOT, 'data', run);
  if (existsSync(directory)) fail(`data/${run}이 이미 있다. 실행마다 새 이름을 쓴다`);
  if (users > SLOT_COUNT * SLOT_CAPACITY) fail('인원이 팝업 정원 50,000명보다 많다');

  const estimate = estimateMs(options);
  if (estimate.totalMs > maxMs) {
    fail(`대기열 설정(${options.capacity} / ${options.batch})이면 약 `
      + `${Math.ceil(estimate.totalMs / 60_000)}분이 걸린다. --max-min을 늘리거나 설정을 바꾼다`);
  }

  const startMs = parseStart(options.start, await readServerNow(target));
  const accounts = readAccounts(options.accounts, users);
  const tokenExpiresMs = accounts.reduce(
    (min, { accessToken }) => Math.min(min, expiresMsOf(accessToken)),
    Infinity,
  );
  if (tokenExpiresMs < startMs + maxMs) {
    fail(`시험이 끝나기 전에 만료되는 토큰이 있다 (가장 이른 만료 ${toSeoulIso(tokenExpiresMs)})`);
  }

  const popupId = await createPopup(options, startMs, accounts[0].accessToken);
  const plan = {
    run,
    target,
    popupId,
    total: users,
    pcCount: pcs,
    startMs,
    rampMs: RAMP_MS,
    maxMs,
    thinkMinMs: THINK_MIN_MS,
    thinkMaxMs: THINK_MAX_MS,
    slotCapacity: SLOT_CAPACITY,
    tokenExpiresMs,
    queue: { capacity: options.capacity, batch: options.batch },
    front: {
      pollMs: QUEUE_POLL_MS,
      timeoutMs: REQUEST_TIMEOUT_MS,
      retryStepsMs: RETRY_STEPS_MS,
      retryMaxMs: RETRY_MAX_MS,
      jitterMin: RETRY_JITTER_MIN,
      jitterMax: RETRY_JITTER_MAX,
    },
  };

  mkdirSync(directory, { recursive: true });
  writeJson(join(directory, 'plan.json'), plan);
  Array.from({ length: pcs }, (unused, order) => order).forEach((order) => {
    // 번갈아 배정한다. journey.js의 순번 계산과 같다
    const mine = accounts.filter((account, index) => index % pcs === order);
    const pcDirectory = join(directory, `pc-${order + 1}`);
    mkdirSync(pcDirectory);
    writeJson(join(pcDirectory, 'plan.json'), {
      ...plan,
      pc: { index: order + 1, count: mine.length },
    });
    writeJson(
      join(pcDirectory, 'accounts.json'),
      mine.map(({ accessToken }) => ({ accessToken })),
    );
  });

  console.log([
    `실행 ${run}: ${users.toLocaleString()}명, PC ${pcs}대, 팝업 ${popupId}`,
    `시작 ${toSeoulIso(startMs)}, 최대 ${maxMs / 60_000}분`,
    `예상: 초당 예약 약 ${Math.round(estimate.perSecond)}건, 약 ${
      Math.ceil(estimate.totalMs / 60_000)}분 (대기열 설정이 ${options.capacity} / ${
      options.batch}일 때)`,
    `각 PC에 복사: loadtest/data/${run}/pc-<번호> (로그인 토큰이 들어 있다)`,
    `각 PC에서 실행: powershell -ExecutionPolicy Bypass -File run-pc.ps1 -Run ${run} -Pc <번호>`,
  ].join('\n'));
};

await main();
