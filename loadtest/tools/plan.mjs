/* global AbortSignal, console, fetch */
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline';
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

// 서산 PC에서 한 번 돌린다 (1-prepare.cmd). 모든 단계의 시험 팝업을 두 벌씩 만들고(API-15),
// 계정을 PC별로 나눠 data 폴더에 넣는다. 각 PC로 보낼 압축 파일도 data 폴더에 만든다.
// 시작 시각은 여기서 정하지 않는다. 각 PC에서 입력한다 (run-pc.ps1).
//
// 값을 빼먹으면 물어본다. 한 번에 적으려면:
// node loadtest/tools/plan.mjs --target https://<주소> --accounts <계정 파일> --pcs 8
//   --capacity 2000 --batch 150 [--stages 100,5000,10000,20000,40000]

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
/** Windows에 들어 있는 tar. zip도 만들고 푼다. Git Bash의 tar는 zip을 모른다 */
const TAR = join(process.env.SystemRoot, 'System32', 'tar.exe');
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const SEOUL_OFFSET_MS = 9 * HOUR_MS;

/** 단계별 인원. PC 한 대의 몫이 MAX_PER_PC를 넘는 단계는 만들지 않는다 */
const STAGE_USERS = [100, 5_000, 10_000, 20_000, 40_000];
/** i7-11700, 32GB PC에서 재서 정했다 (12-22) */
const MAX_PER_PC = 5_000;
/** 같은 단계를 다시 할 수 있게 팝업을 만드는 벌 수 */
const ATTEMPTS = 2;

/** 줄 서기를 이 시간에 걸쳐 보낸다 (docs/07-plan.md 5절) */
const RAMP_MS = 10_000;
/** 시간대를 고르는 시간 (가정, docs/06-open-questions.md D-9) */
const THINK_MIN_MS = 5_000;
const THINK_MAX_MS = 15_000;
/** 최대 시간은 예상의 두 배, 적어도 3분. 다음 단계는 그보다 2분 뒤에 시작한다 */
const MIN_MAX_MINUTES = 3;
const REST_MINUTES = 2;

/** 시험 팝업. 시간대 하나의 정원은 백엔드가 10,000까지만 받는다 */
const SLOT_COUNT = 5;
const SLOT_CAPACITY = 10_000;
const FIRST_SLOT_HOUR = 10;
/** 만들고 1분 뒤 열린다. 시간대는 이틀 뒤라 다음 날 시험해도 지나지 않는다 */
const OPEN_AFTER_MS = MINUTE_MS;
const SLOT_AFTER_DAYS = 2;
const CREATE_TRIES = 3;

/** 각 PC로 보낼 것. 압축을 풀면 이 이름의 폴더 하나가 나온다 */
const BUNDLE_FOLDER = 'loadtest';
const BUNDLE_ITEMS = [
  '2-start-pc.cmd',
  'run-pc.ps1',
  'scenarios',
  'lib',
  'bin/k6.exe',
  'data/plan.json',
  'data/accounts',
];
/** 보낸 파일의 목록. 시험이 끝난 PC는 여기 적힌 파일만 지운다 (run-pc.ps1) */
const BUNDLE_LIST = 'files.txt';

const K6_VERSION = '2.4.0';
const K6_NAME = `k6-v${K6_VERSION}-windows-amd64`;
const K6_URL = `https://github.com/grafana/k6/releases/download/v${K6_VERSION}/${K6_NAME}.zip`;
/** 릴리스의 k6-v2.4.0-checksums.txt에 있는 값 */
const K6_SHA256 = 'aaa90b3afc336faf90172c7addf45c4f41305f6f188e3d564f79466e80ac68e3';

const fail = (message) => {
  console.error(`\n중단: ${message}`);
  process.exit(1);
};

const toSeoulIso = (ms) => `${new Date(ms + SEOUL_OFFSET_MS).toISOString().slice(0, 19)}+09:00`;
const toSeoulDate = (ms) => toSeoulIso(ms).slice(0, 10);

const QUESTIONS = {
  target: { text: '대상 주소 (예: https://abc.cloudfront.net): ' },
  accounts: { text: '계정 파일 (파일을 이 창에 끌어다 놓아도 된다): ' },
  pcs: { text: 'PC 수 (그냥 Enter면 8): ', fallback: '8' },
  capacity: { text: '대기열 설정: 동시에 입장할 수 있는 사람 수 (Enter면 2000): ', fallback: '2000' },
  batch: { text: '대기열 설정: 1초에 부르는 사람 수 (Enter면 150): ', fallback: '150' },
};

/** 명령에 적지 않은 값을 차례로 묻는다 */
const askMissing = async (values) => {
  const missing = Object.keys(QUESTIONS).filter((name) => !values[name]);
  if (missing.length === 0) return values;
  const prompt = createInterface({ input: process.stdin });
  const lines = prompt[Symbol.asyncIterator]();
  const answers = await missing.reduce(async (previous, name) => {
    const done = await previous;
    const { text, fallback = '' } = QUESTIONS[name];
    process.stdout.write(text);
    const { value, done: isClosed } = await lines.next();
    if (isClosed) return fail('입력이 끝났다');
    return { ...done, [name]: value.trim().replace(/^"(.*)"$/, '$1') || fallback };
  }, Promise.resolve({}));
  prompt.close();
  return { ...values, ...answers };
};

const readOptions = async () => {
  const { values } = parseArgs({
    options: {
      target: { type: 'string' },
      accounts: { type: 'string' },
      pcs: { type: 'string' },
      capacity: { type: 'string' },
      batch: { type: 'string' },
      stages: { type: 'string' },
    },
  });
  const options = await askMissing(values);
  const target = options.target.replace(/\/+$/, '');
  if (!/^https?:\/\/[^/]+$/.test(target)) fail('대상 주소는 https://주소 까지만 적는다 (/api는 뺀다)');
  const integer = (name, text) => {
    const value = Number(text);
    if (!Number.isInteger(value) || value < 1) fail(`${name}은 1 이상의 정수로 적는다`);
    return value;
  };
  const pcs = integer('PC 수', options.pcs);
  const stageUsers = options.stages
    ? options.stages.split(',').map((text) => integer('단계별 인원', text))
    : STAGE_USERS.filter((users) => users <= pcs * MAX_PER_PC);
  if (Math.max(...stageUsers) > SLOT_COUNT * SLOT_CAPACITY) fail('인원이 팝업 정원 50,000명보다 많다');
  return {
    target,
    accounts: options.accounts,
    pcs,
    stageUsers,
    queue: {
      capacity: integer('동시에 입장할 수 있는 사람 수', options.capacity),
      batch: integer('1초에 부르는 사람 수', options.batch),
    },
  };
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
  const all = paths.split(',').flatMap((path) => {
    if (!existsSync(path.trim())) fail(`계정 파일이 없다: ${path.trim()}`);
    return JSON.parse(readFileSync(path.trim(), 'utf8'));
  });
  if (all.length < needed) fail(`계정이 모자란다 (${all.length}개, 필요한 수 ${needed}개)`);
  const accounts = all.slice(0, needed);
  if (new Set(accounts.map(({ memberId }) => String(memberId))).size !== needed) {
    fail('같은 회원이 두 번 들어 있다');
  }
  return accounts;
};

/** 대기열 설정으로 전원이 끝나는 시간을 어림해 최대 시간과 다음 단계까지의 간격을 정한다 */
const planStage = (users, { capacity, batch }) => {
  const holdSeconds = (THINK_MIN_MS + THINK_MAX_MS) / 2 / 1000 + QUEUE_POLL_MS / 1000 + 1;
  const perSecond = Math.min(batch, capacity / holdSeconds);
  const expectedMs = RAMP_MS + (users / perSecond + holdSeconds) * 1000;
  const maxMinutes = Math.max(MIN_MAX_MINUTES, Math.ceil((expectedMs * 2) / MINUTE_MS));
  return {
    users,
    expectedMs: Math.round(expectedMs),
    maxMs: maxMinutes * MINUTE_MS,
    gapMs: (maxMinutes + REST_MINUTES) * MINUTE_MS,
  };
};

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

/** 시험 팝업 하나를 등록한다. 답을 못 받으면 같은 키와 같은 본문으로만 다시 보낸다 */
const createPopup = async (target, name, token) => {
  const openMs = await readServerNow(target) + OPEN_AFTER_MS;
  const date = toSeoulDate(openMs + SLOT_AFTER_DAYS * 24 * HOUR_MS);
  const firstSlotMs = Date.parse(`${date}T00:00:00+09:00`) + FIRST_SLOT_HOUR * HOUR_MS;
  const body = JSON.stringify({
    name,
    location: '부하 테스트',
    description: '부하 테스트용 팝업이에요. 예약하지 마세요.',
    operationStartDate: date,
    operationEndDate: date,
    bookingOpensAt: toSeoulIso(openMs),
    maxCompanions: 0,
    timeSlots: Array.from({ length: SLOT_COUNT }, (unused, index) => ({
      startsAt: toSeoulIso(firstSlotMs + index * HOUR_MS),
      endsAt: toSeoulIso(firstSlotMs + (index + 1) * HOUR_MS),
      capacity: SLOT_CAPACITY,
    })),
  });
  const send = async (triesLeft) => {
    const response = await fetch(`${target}/api/host/popups`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKeyOf(`${target}|${name}`),
      },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }).catch(() => null);
    const isUnknown = response === null || response.status >= 500;
    if (isUnknown && triesLeft > 1) return send(triesLeft - 1);
    if (isUnknown) return fail(`팝업 등록의 답을 받지 못했다 (${name})`);
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data?.popupId) {
      return fail(`팝업 등록 실패 (${name}, HTTP ${response.status} ${result?.code ?? ''}) `
        + `${JSON.stringify(result?.fieldErrors ?? [])}`);
    }
    return { popupId: String(result.data.popupId), openMs };
  };
  return send(CREATE_TRIES);
};

/** 단계마다 팝업을 두 벌씩, 하나씩 차례로 만든다 */
const createPopups = (stages, id, target, token) => {
  const jobs = stages.flatMap((stage, index) => {
    return Array.from({ length: ATTEMPTS }, (unused, attempt) => ({ index, attempt: attempt + 1 }));
  });
  return jobs.reduce(async (previous, { index, attempt }) => {
    const done = await previous;
    const popup = await createPopup(target, `LT-${id}-${index}-${attempt}`, token);
    return [...done, { ...popup, index }];
  }, Promise.resolve([]));
};

/** 발생기 PC에 나눠 줄 k6. 없으면 공식 릴리스에서 받고, 체크섬이 같을 때만 쓴다 */
const prepareK6 = async () => {
  const bin = join(ROOT, 'bin');
  if (existsSync(join(bin, 'k6.exe'))) return;
  console.log(`k6 ${K6_VERSION}을 받는다: ${K6_URL}`);
  const response = await fetch(K6_URL).catch(() => null);
  if (!response?.ok) fail('k6를 받지 못했다. README의 방법으로 bin 폴더에 직접 넣는다');
  const zip = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(zip).digest('hex') !== K6_SHA256) {
    fail('받은 k6 파일의 체크섬이 다르다. 쓰지 않는다');
  }
  mkdirSync(bin, { recursive: true });
  const zipPath = join(bin, 'k6.zip');
  writeFileSync(zipPath, zip);
  execFileSync(TAR, ['-xf', zipPath, '-C', bin]);
  renameSync(join(bin, K6_NAME, 'k6.exe'), join(bin, 'k6.exe'));
  rmSync(join(bin, K6_NAME), { recursive: true });
  rmSync(zipPath);
};

const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value));

/** 파일이면 그 파일, 폴더면 안의 모든 파일. ROOT에서 본 경로로 돌려준다 */
const listFiles = (item) => {
  if (statSync(join(ROOT, item)).isFile()) return [item];
  return readdirSync(join(ROOT, item)).flatMap((name) => listFiles(`${item}/${name}`));
};

/** 각 PC로 보낼 압축 파일 하나를 만든다. 8대가 모두 같은 파일을 받는다 */
const writeBundle = (id) => {
  const staging = join(DATA, 'send');
  const folder = join(staging, BUNDLE_FOLDER);
  const files = BUNDLE_ITEMS.flatMap(listFiles);
  files.forEach((file) => {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    copyFileSync(join(ROOT, file), join(folder, file));
  });
  writeFileSync(join(folder, BUNDLE_LIST), files.join('\r\n'));
  // 이름에 id를 넣는다. 받은 PC가 이 준비의 파일만 골라 지울 수 있다
  const zipName = `loadtest-${id}.zip`;
  execFileSync(TAR, ['-a', '-cf', `../${zipName}`, BUNDLE_FOLDER], { cwd: staging });
  rmSync(staging, { recursive: true });
  return join(DATA, zipName);
};

const main = async () => {
  const {
    target,
    accounts: accountPaths,
    pcs,
    stageUsers,
    queue,
  } = await readOptions();
  const accounts = readAccounts(accountPaths, Math.max(...stageUsers));
  const stages = stageUsers.map((users) => planStage(users, queue));

  const nowMs = await readServerNow(target);
  const totalMs = stages.reduce((sum, { gapMs }) => sum + gapMs, 0);
  const tokenExpiresMs = accounts.reduce(
    (min, { accessToken }) => Math.min(min, expiresMsOf(accessToken)),
    Infinity,
  );
  if (tokenExpiresMs < nowMs + totalMs) {
    fail(`모든 단계에 약 ${totalMs / MINUTE_MS}분이 걸리는데, 그 전에 만료되는 토큰이 있다 `
      + `(가장 이른 만료 ${toSeoulIso(tokenExpiresMs)})`);
  }
  await prepareK6();

  const id = toSeoulIso(nowMs).slice(5, 19).replace(/[-:]/g, '').replace('T', '-');
  const popups = await createPopups(stages, id, target, accounts[0].accessToken);
  const plan = {
    id,
    target,
    pcCount: pcs,
    rampMs: RAMP_MS,
    thinkMinMs: THINK_MIN_MS,
    thinkMaxMs: THINK_MAX_MS,
    slotCapacity: SLOT_CAPACITY,
    openMs: Math.max(...popups.map(({ openMs }) => openMs)),
    tokenExpiresMs,
    queue,
    front: {
      pollMs: QUEUE_POLL_MS,
      timeoutMs: REQUEST_TIMEOUT_MS,
      retryStepsMs: RETRY_STEPS_MS,
      retryMaxMs: RETRY_MAX_MS,
      jitterMin: RETRY_JITTER_MIN,
      jitterMax: RETRY_JITTER_MAX,
    },
    stages: stages.map((stage, index) => ({
      ...stage,
      popupIds: popups.filter((popup) => popup.index === index).map(({ popupId }) => popupId),
    })),
  };

  // 이전 준비의 토큰이 섞이지 않게 비우고 새로 쓴다. results 폴더는 건드리지 않는다
  rmSync(DATA, { recursive: true, force: true });
  mkdirSync(join(DATA, 'accounts'), { recursive: true });
  writeJson(join(DATA, 'plan.json'), plan);
  Array.from({ length: pcs }, (unused, order) => order).forEach((order) => {
    // 번갈아 배정한다. journey.js의 순번 계산과 같다
    const mine = accounts.filter((account, index) => index % pcs === order);
    writeJson(
      join(DATA, 'accounts', `pc-${order + 1}.json`),
      mine.map(({ accessToken }) => ({ accessToken })),
    );
  });

  const bundlePath = writeBundle(id);
  const bundleMb = Math.ceil(statSync(bundlePath).size / 1024 / 1024);

  console.log([
    '',
    `준비를 마쳤다 (${id}). PC ${pcs}대, 시험 팝업 ${popups.length}개.`,
    '',
    ...stages.map(({ users, expectedMs, maxMs }, index) => `  ${index}단계 ${
      users.toLocaleString()}명: 약 ${Math.ceil(expectedMs / MINUTE_MS)}분, 최대 ${
      maxMs / MINUTE_MS}분`),
    '',
    `모든 단계에 약 ${totalMs / MINUTE_MS}분이 걸린다. 토큰이 ${
      toSeoulIso(tokenExpiresMs).slice(5, 16).replace('T', ' ')}에 만료되니 그 전에 끝낸다.`,
    '',
    `보낼 파일 (${bundleMb}MB): ${bundlePath}`,
    '이 파일 하나를 모든 PC로 보낸다. 각 PC에서 압축을 풀고 2-start-pc.cmd를 더블클릭한다.',
    '로그인 토큰이 들어 있다. 나에게 보내는 메시지로만 보내고, 단체 채널에는 올리지 않는다.',
  ].join('\n'));
};

await main();
