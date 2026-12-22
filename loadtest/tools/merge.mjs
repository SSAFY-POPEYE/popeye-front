/* global console */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// 각 PC가 보낸 결과 파일을 내려받은 뒤 서산 PC에서 돌린다 (3-result.cmd).
// 다운로드 폴더나 results 폴더에 있는 result-<준비 이름>-pc-N.zip을 찾아 results 폴더에 푼다.
// results/<준비 이름>/<단계>-<시도> 폴더를 모두 판정하고, 자세한 표를 report.md에 쓴다.
// 판정: 무효(부하를 제대로 내지 못함) → 실패 → 통과. 모두 통과가 아니면 종료 코드 1.

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RESULTS = join(ROOT, 'results');
/** Windows에 들어 있는 tar. zip도 푼다 */
const TAR = join(process.env.SystemRoot, 'System32', 'tar.exe');

/** 첫 줄 서기의 p99 기준 (docs/07-plan.md 5절) */
const FIRST_P99_LIMIT_MS = 1_000;
/** 첫 요청이 계획보다 이만큼 늦으면 발생기가 모자란 것이다 */
const LATE_LIMIT_MS = 1_000;
const SEOUL_OFFSET_MS = 9 * 3_600_000;
const CPU_LIMIT = 80;
const MEMORY_LIMIT = 90;
/** 폴링 성공률 기준 (가정, docs/06-open-questions.md D-9) */
const POLL_OK_LIMIT = 0.999;

const API_NAMES = {
  '06': '내 상태',
  '07': '줄 서기',
  '08': '대기 현황',
  '09': '입장',
  10: '제한 시간 시작',
  11: '시간대 조회',
  12: '예약',
  13: '예약 상세',
};

/** 응답을 받지 못한 이유. k6의 error_code (https://grafana.com/docs/k6/latest/javascript-api/error-codes/) */
const NO_RESPONSE_REASONS = {
  1050: '시간 초과',
  1101: 'DNS에서 주소를 찾지 못함',
  1211: '연결 시간 초과',
  1212: '연결 거부',
  1220: '연결 끊김',
};
const describeNoResponse = (err) => `${NO_RESPONSE_REASONS[err] ?? '응답 없음'}(${err})`;

const percentile = (values, ratio) => {
  if (values.length === 0) return null;
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * ratio) - 1)];
};

const maxOf = (values) => values.reduce((max, value) => Math.max(max, value), 0);
const formatClock = (ms) => new Date(ms + SEOUL_OFFSET_MS).toISOString().slice(11, 19);
const sumOf = (values) => values.reduce((sum, value) => sum + value, 0);
const countRepeated = (values) => values.length - new Set(values).size;
const countBy = (values) => values.reduce(
  (counts, value) => counts.set(value, (counts.get(value) ?? 0) + 1),
  new Map(),
);
const describe = (counts) => [...counts].map(([name, count]) => `${name} ${count}건`).join(', ');

const readLines = (path) => {
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line));
};

/** monitor.csv: 서버 기준 시각(ms), CPU %, 메모리 %, k6 메모리(MB). 시작 시각부터만 본다 */
const readMonitor = (path, startMs) => {
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .slice(1)
    .filter(Boolean)
    .map((line) => line.split(',').map(Number))
    .filter(([at]) => at >= startMs)
    .map(([, cpu, memory, k6Mb]) => ({ cpu, memory, k6Mb }));
};

const readPc = (runDirectory, index) => {
  const directory = join(runDirectory, `pc-${index}`);
  const files = ['run.json', 'users.jsonl', 'summary.json', 'monitor.csv'];
  const missing = files.filter((file) => !existsSync(join(directory, file)));
  if (missing.length > 0) return { index, missing };
  const lines = readLines(join(directory, 'users.jsonl'));
  const { startMs } = JSON.parse(readFileSync(join(directory, 'run.json'), 'utf8'));
  return {
    index,
    missing,
    startMs,
    firsts: lines.filter((line) => line.t !== undefined),
    ends: lines.filter((line) => line.e !== undefined),
    summary: JSON.parse(readFileSync(join(directory, 'summary.json'), 'utf8')),
    monitor: readMonitor(join(directory, 'monitor.csv'), startMs),
  };
};

const countMetric = (pcs, name) => sumOf(pcs.map(({ summary }) => summary[name]?.count ?? 0));

const judge = (plan, pcs) => {
  const complete = pcs.filter(({ missing }) => missing.length === 0);
  const firsts = complete.flatMap((pc) => pc.firsts);
  const ends = complete.flatMap((pc) => pc.ends);
  const reserved = ends.filter(({ end }) => end === 'RESERVED');

  const firstP99 = percentile(firsts.map(({ ms }) => ms), 0.99);
  const maxLate = maxOf(firsts.map(({ late }) => late));
  const numbers = firsts.filter(({ number }) => number !== null).map(({ number }) => number);
  const badFirsts = firsts.filter(({ status }) => status !== 201);
  const pollPasses = sumOf(complete.map(({ summary }) => summary.lt_poll_ok?.passes ?? 0));
  const pollFails = sumOf(complete.map(({ summary }) => summary.lt_poll_ok?.fails ?? 0));
  const pollRate = pollPasses / Math.max(1, pollPasses + pollFails);
  const slotCounts = countBy(reserved.filter(({ slotId }) => slotId).map(({ slotId }) => slotId));

  const invalid = [
    ...pcs.filter(({ missing }) => missing.length > 0)
      .map(({ index, missing }) => `PC ${index}의 결과가 없다 (${missing.join(', ')})`),
    ...(new Set(complete.map(({ startMs }) => startMs)).size <= 1 ? [] : [
      `시작 시각이 PC마다 다르다 (${complete
        .map(({ index, startMs }) => `${index}번 ${formatClock(startMs)}`).join(', ')})`,
    ]),
    ...complete.filter(({ monitor }) => monitor.length === 0)
      .map(({ index }) => `PC ${index}의 CPU·메모리 기록이 비어 있다`),
    ...complete.filter(({ monitor }) => maxOf(monitor.map(({ cpu }) => cpu)) >= CPU_LIMIT)
      .map(({ index }) => `PC ${index}의 CPU가 ${CPU_LIMIT}%를 넘었다`),
    ...complete.filter(({ monitor }) => maxOf(monitor.map(({ memory }) => memory)) >= MEMORY_LIMIT)
      .map(({ index }) => `PC ${index}의 메모리가 ${MEMORY_LIMIT}%를 넘었다`),
    ...(firsts.length === plan.total ? [] : [
      `첫 줄 서기가 ${firsts.length}건이다 (계획 ${plan.total}건)`,
    ]),
    ...(maxLate <= LATE_LIMIT_MS ? [] : [`첫 요청이 최대 ${maxLate}ms 늦게 나갔다`]),
    ...(countRepeated(firsts.map(({ t }) => t)) === 0 ? [] : ['같은 순번이 두 번 나왔다']),
  ];

  // 결과가 하나도 없으면 무효만 알린다
  const failed = firsts.length === 0 ? [] : [
    ...(badFirsts.length === 0 ? [] : [
      `첫 줄 서기 실패 ${badFirsts.length}건 (${describe(countBy(
        badFirsts.map(({ status, code, err }) => code ?? (status || describeNoResponse(err))),
      ))})`,
    ]),
    ...(firstP99 < FIRST_P99_LIMIT_MS ? [] : [
      `첫 줄 서기 p99가 ${firstP99}ms다 (기준 ${FIRST_P99_LIMIT_MS}ms 미만)`,
    ]),
    ...(countRepeated(numbers) === 0 ? [] : [`중복 번호 ${countRepeated(numbers)}건`]),
    ...(reserved.length === plan.total ? [] : [
      `확정 예약이 ${reserved.length}건이다 (인원 ${plan.total}명)`,
    ]),
    ...(countRepeated(reserved.map(({ reservationId }) => reservationId)) === 0 ? [] : [
      '같은 예약 ID가 두 사람에게 나왔다',
    ]),
    ...([...slotCounts].every(([, count]) => count <= plan.slotCapacity) ? [] : [
      `정원 ${plan.slotCapacity}명을 넘은 시간대가 있다`,
    ]),
    ...(sumOf(ends.map(({ soldOutCount }) => soldOutCount)) === 0 ? [] : [
      `마감 응답 ${sumOf(ends.map(({ soldOutCount }) => soldOutCount))}건 (정원이 남아야 한다)`,
    ]),
    ...(pollRate >= POLL_OK_LIMIT ? [] : [
      `폴링 성공률이 ${(pollRate * 100).toFixed(2)}%다 (기준 ${POLL_OK_LIMIT * 100}%)`,
    ]),
  ];

  return {
    complete,
    firsts,
    ends,
    reserved,
    firstP99,
    maxLate,
    pollRate,
    polls: pollPasses + pollFails,
    slotCounts,
    invalid,
    failed,
  };
};

const formatMs = (value) => (value === null ? '-' : `${Math.round(value).toLocaleString()}ms`);

/** PC마다 구한 p99의 범위. 전체 p99는 이 사이에 있다 */
const apiRow = (complete, [number, name]) => {
  const values = complete.map(({ summary }) => summary[`lt_ms_api${number}`]).filter(Boolean);
  if (values.length === 0) return null;
  const range = (stat) => {
    const list = values.map((value) => value[stat]);
    const [min, max] = [Math.min(...list), Math.max(...list)];
    return min === max ? formatMs(min) : `${formatMs(min)}~${formatMs(max)}`;
  };
  const count = sumOf(values.map((value) => value.count));
  return `| API-${number} ${name} | ${count.toLocaleString()} | ${range('med')} | ${range('p(99)')} | ${
    formatMs(maxOf(values.map(({ max }) => max)))} |`;
};

const verdictOf = ({ invalid, failed }) => {
  if (invalid.length > 0) return '무효';
  return failed.length > 0 ? '실패' : '통과';
};

const buildReport = (plan, result) => {
  const {
    complete,
    firsts,
    ends,
    reserved,
  } = result;
  const verdict = verdictOf(result);
  const firstMs = firsts.map(({ ms }) => ms);
  const reserveMs = reserved.filter(({ reserveMs: ms }) => ms !== null)
    .map(({ reserveMs: ms }) => ms);
  const lastDoneMs = maxOf(reserved.map(({ doneMs }) => doneMs));
  const perSecond = countBy(reserved.map(({ doneMs }) => Math.floor(doneMs / 1000)));
  const receivedMb = countMetric(complete, 'data_received') / 1_000_000;

  return [
    `## ${plan.name}`,
    '',
    `**판정: ${verdict}**`,
    '',
    ...result.invalid.map((reason) => `- 무효: ${reason}`),
    ...result.failed.map((reason) => `- 실패: ${reason}`),
    ...(result.invalid.length + result.failed.length > 0 ? [''] : []),
    `- 대상 ${plan.target}, 팝업 ${plan.popupId}, 시작 ${plan.startMs ? formatClock(plan.startMs) : '-'}`,
    `- ${plan.total.toLocaleString()}명, PC ${plan.pcCount}대, `
      + `대기열 설정(적은 값) ${plan.queue.capacity} / ${plan.queue.batch}`,
    '',
    '| 항목 | 값 |',
    '| --- | --- |',
    `| 첫 줄 서기 | ${firsts.length.toLocaleString()}건, p50 ${
      formatMs(percentile(firstMs, 0.5))}, p99 ${formatMs(result.firstP99)}, 최대 ${
      formatMs(maxOf(firstMs))} |`,
    `| 가장 늦게 나간 첫 요청 | ${formatMs(result.maxLate)} |`,
    `| 확정 예약 | ${reserved.length.toLocaleString()}건 / ${plan.total.toLocaleString()}명 |`,
    `| 끝난 모습 | ${describe(countBy(ends.map(({ end }) => end))) || '-'} |`,
    `| 시간대별 예약 | ${describe(result.slotCounts) || '-'} |`,
    `| 예약 첫 응답 | p50 ${formatMs(percentile(reserveMs, 0.5))}, p99 ${
      formatMs(percentile(reserveMs, 0.99))} |`,
    `| 전원이 끝난 시간 | ${(lastDoneMs / 1000).toFixed(0)}초 (초당 예약 최대 ${
      maxOf([...perSecond.values()])}건) |`,
    `| 폴링 | ${result.polls.toLocaleString()}건, 성공률 ${(result.pollRate * 100).toFixed(3)}% |`,
    `| 실패한 요청 | 5xx ${countMetric(complete, 'lt_fail_5xx')}건, 시간 초과 ${
      countMetric(complete, 'lt_fail_timeout')}건, 끊김 ${
      countMetric(complete, 'lt_fail_network')}건, 다시 보냄 ${
      countMetric(complete, 'lt_retries')}건 |`,
    `| 전체 요청 | ${countMetric(complete, 'http_reqs').toLocaleString()}건, 받은 양 ${
      receivedMb.toFixed(0)}MB |`,
    '',
    '### API별 시간 (PC마다 구한 값의 범위)',
    '',
    '| API | 요청 수 | p50 | p99 | 최대 |',
    '| --- | --- | --- | --- | --- |',
    ...Object.entries(API_NAMES)
      .toSorted(([a], [b]) => Number(a) - Number(b))
      .map((entry) => apiRow(complete, entry))
      .filter(Boolean),
    '',
    '### PC별',
    '',
    '| PC | 인원 | 최대 CPU | 최대 메모리 | k6 메모리 | 1명당 |',
    '| --- | --- | --- | --- | --- | --- |',
    ...complete.map(({ index, firsts: mine, monitor }) => {
      const k6Mb = maxOf(monitor.map((row) => row.k6Mb));
      return `| ${index} | ${mine.length.toLocaleString()} | ${
        maxOf(monitor.map(({ cpu }) => cpu))}% | ${
        maxOf(monitor.map(({ memory }) => memory))}% | ${k6Mb.toLocaleString()}MB | ${
        (k6Mb / Math.max(1, mine.length)).toFixed(2)}MB |`;
    }),
    '',
  ].join('\n');
};

const readRun = (plan, directory, folder) => {
  const [stage, attempt] = folder.split('-').map(Number);
  const pcs = Array.from({ length: plan.pcCount }, (unused, order) => {
    return readPc(join(directory, folder), order + 1);
  });
  const { users, popupIds } = plan.stages[stage];
  const run = {
    ...plan,
    name: `${stage}단계 ${users.toLocaleString()}명 (${attempt}번째 시도)`,
    total: users,
    popupId: popupIds[attempt - 1],
    startMs: pcs.find(({ startMs }) => startMs)?.startMs ?? null,
  };
  return { run, result: judge(run, pcs) };
};

/** 이 준비의 결과 파일. 받은 시각 순서다. 같은 이름을 다시 받으면 이름 뒤에 (1)이 붙는다 */
const findZips = (plan) => {
  const pattern = new RegExp(`^result-${plan.id}-pc-(\\d+)(\\D.*)?\\.zip$`);
  return [RESULTS, join(homedir(), 'Downloads')]
    .filter((directory) => existsSync(directory))
    .flatMap((directory) => readdirSync(directory)
      .filter((name) => pattern.test(name))
      .map((name) => ({
        name,
        path: join(directory, name),
        pc: Number(name.match(pattern)[1]),
      })))
    .toSorted((a, b) => statSync(a.path).mtimeMs - statSync(b.path).mtimeMs);
};

/** 임시 폴더에 풀고 결과 파일만 옮긴다. 덜 받은 파일이 results 폴더에 섞이지 않는다 */
const unpack = (plan, { name, path }) => {
  const temporary = mkdtempSync(join(tmpdir(), 'loadtest-'));
  try {
    copyFileSync(path, join(temporary, 'result.zip'));
    execFileSync(TAR, ['-xf', 'result.zip'], { cwd: temporary, stdio: 'pipe' });
    const isResult = new RegExp(`^${plan.id}/\\d+-\\d+/pc-\\d+/[^/]+$`);
    readdirSync(temporary, { recursive: true })
      .map((file) => file.replaceAll('\\', '/'))
      .filter((file) => isResult.test(file))
      .forEach((file) => {
        mkdirSync(dirname(join(RESULTS, file)), { recursive: true });
        copyFileSync(join(temporary, file), join(RESULTS, file));
      });
  } catch {
    console.error(`${name}을 풀지 못했다. 덜 받은 파일일 수 있다. 지우고 다시 받는다 (${path})`);
    process.exitCode = 1;
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
};

/** 받은 결과 파일을 모두 푼다. 같은 PC의 파일이 여럿이면 나중에 받은 것이 남는다 */
const unpackAll = (plan) => {
  const zips = findZips(plan);
  zips.forEach((zip) => unpack(plan, zip));
  if (process.exitCode) process.exit();
  if (zips.length === 0) return;
  const numbers = Array.from({ length: plan.pcCount }, (unused, order) => order + 1);
  const received = numbers.filter((number) => zips.some(({ pc }) => pc === number));
  const waiting = numbers.filter((number) => !received.includes(number));
  console.log(`받은 결과: ${received.join(', ')}번 PC (${plan.pcCount}대 중 ${received.length}대)`);
  if (waiting.length > 0) console.log(`아직 없는 결과: ${waiting.join(', ')}번 PC`);
  console.log('');
};

const main = () => {
  const planPath = join(ROOT, 'data', 'plan.json');
  if (!existsSync(planPath)) {
    console.error('data/plan.json이 없다. 1-prepare.cmd를 돌린 loadtest 폴더에서 실행한다');
    process.exit(1);
  }
  const plan = JSON.parse(readFileSync(planPath, 'utf8'));
  unpackAll(plan);
  const directory = join(RESULTS, plan.id);
  const folders = existsSync(directory)
    ? readdirSync(directory).filter((name) => /^\d+-\d+$/.test(name)).toSorted()
    : [];
  if (folders.length === 0) {
    console.error(`결과가 없다. 각 PC가 보낸 result-${plan.id}-pc-N.zip을 `
      + '다운로드 폴더에 받은 뒤 다시 실행한다');
    process.exit(1);
  }

  const runs = folders.map((folder) => readRun(plan, directory, folder));
  console.log(`부하 테스트 ${plan.id}\n`);
  runs.forEach(({ run, result }) => {
    console.log(`[${verdictOf(result)}] ${run.name}`);
    console.log(`  줄 서기 p99 ${formatMs(result.firstP99)}, 확정 예약 ${
      result.reserved.length.toLocaleString()}건`);
    [...result.invalid, ...result.failed].forEach((reason) => console.log(`  - ${reason}`));
  });

  const reportPath = join(directory, 'report.md');
  writeFileSync(reportPath, [
    `# 부하 테스트 결과: ${plan.id}`,
    '',
    'DB의 예약 건수, 회원당 1건, 정원 초과는 백엔드가 따로 대조한다.',
    '',
    ...runs.map(({ run, result }) => buildReport(run, result)),
  ].join('\n'));
  console.log(`\n자세한 표: ${reportPath}`);
  process.exitCode = runs.every(({ result }) => verdictOf(result) === '통과') ? 0 : 1;
};

main();
