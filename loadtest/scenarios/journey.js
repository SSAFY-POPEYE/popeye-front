/* global __ENV */
import { sleep } from 'k6';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';
import { Counter, Rate } from 'k6/metrics';
import { createApi } from '../lib/api.js';
import {
  REQUEST_TYPE,
  isRetryableFor,
  isUncertain,
  retryDelayMs,
} from '../lib/retry.js';

// 가상 사용자 한 명 = 실제 사용자 한 명. 줄 서기 → 2초 폴링 → 입장 → 예약까지 한 번만 한다.
// 요청 순서와 재시도는 프론트와 같다 (src/features/queue/useQueueFlow.js, reservation/*.js).
// run-pc.ps1이 실행한다. 직접 실행하지 않는다.
//
// 결과는 두 가지다.
// - users.jsonl: 사용자마다 두 줄. t는 첫 줄 서기, e는 끝난 모습. 토큰과 회원 ID는 적지 않는다.
// - summary.json: 폴링 성공률, API별 시간 같은 합계.

const prepared = JSON.parse(open(`${__ENV.LT_DATA}/plan.json`));
const accounts = new SharedArray('accounts', () => {
  return JSON.parse(open(`${__ENV.LT_DATA}/accounts.json`));
});

const stage = prepared.stages[Number(__ENV.LT_STAGE)];
const pcIndex = Number(__ENV.LT_PC);

/** 이번 실행. 단계, 몇 번째 시도, PC 번호, 시작 시각은 run-pc.ps1이 넘긴다 */
const plan = {
  ...prepared,
  total: stage.users,
  maxMs: stage.maxMs,
  popupId: stage.popupIds[Number(__ENV.LT_ATTEMPT) - 1],
  startMs: Number(__ENV.LT_START_MS),
  pc: {
    index: pcIndex,
    count: Math.ceil((stage.users - pcIndex + 1) / prepared.pcCount),
  },
};

/** 서버 시각 - 이 PC의 시각. run-pc.ps1이 API-05로 잰다. PC 시계가 틀려도 같은 순간에 시작한다 */
const OFFSET_MS = Number(__ENV.LT_OFFSET_MS ?? 0);
const now = () => Date.now() + OFFSET_MS;

const endMs = plan.startMs + plan.maxMs;

/** 이 시간이 지난 뒤부터 자동 중단 기준을 본다 */
const ABORT_AFTER_MS = 60_000;

const seconds = (ms) => `${Math.max(1, Math.ceil(ms / 1000))}s`;

export const options = {
  scenarios: {
    journey: {
      executor: 'per-vu-iterations',
      vus: plan.pc.count,
      iterations: 1,
      // 사용자는 endMs에 스스로 멈춘다. 이 값은 그보다 넉넉한 마지막 선이다
      maxDuration: seconds(endMs - now() + 60_000),
      gracefulStop: '30s',
    },
  },
  thresholds: {
    // 요청의 90% 이상이 실패하면 서버가 무너진 것으로 보고 멈춘다
    lt_answered: [{
      threshold: 'rate>0.1',
      abortOnFail: true,
      delayAbortEval: seconds(plan.startMs - now() + ABORT_AFTER_MS),
    }],
  },
  systemTags: ['status', 'name', 'error_code'],
  summaryTrendStats: ['count', 'med', 'p(99)', 'max'],
};

const pollOk = new Rate('lt_poll_ok');
const retries = new Counter('lt_retries');

const record = (line) => console.log(JSON.stringify(line));

/** ms만큼 쉰다. 종료 시각을 넘기지 않는다 */
const pause = (ms) => {
  const left = Math.min(ms, endMs - now());
  if (left > 0) sleep(left / 1000);
};

const isOver = () => now() >= endMs;

/** 다시 보내도 되는 실패면 간격을 두고 같은 요청을 다시 보낸다. 첫 요청은 바로 보낸다 */
const sendUntilDone = (send, requestType, first = send()) => {
  let result = first;
  let attempt = 0;
  while (isRetryableFor(requestType, result) && !isOver()) {
    pause(retryDelayMs(attempt, result, plan.front));
    retries.add(1);
    attempt += 1;
    result = send();
  }
  return result;
};

/** 응답에 확정 예약이 있으면 예약 ID */
const reservationIdOf = (result) => {
  if (!result.ok || result.code !== 'RESERVATION_CONFIRMED') return null;
  return result.data?.reservationId ?? null;
};

/** 끝난 모습. 시간이 다 됐으면 마지막 실패 대신 미완료로 적는다 */
const ended = (result) => ({ end: isOver() ? 'TIME_OVER' : result.code ?? `HTTP_${result.status}` });

/** 내 상태(API-06)로 이어 갈 곳을 정한다. 입장했으면 entry, 예약했으면 reservationId */
const recheck = (api) => {
  const status = sendUntilDone(api.myStatus, REQUEST_TYPE.FLOW_QUERY);
  const reservationId = reservationIdOf(status);
  if (reservationId) return { reservationId };
  if (status.code === 'ENTRY_GRANTED' && status.data?.entry) return { entry: status.data.entry };
  if (status.data?.ticket && ['QUEUE_WAITING', 'QUEUE_READY'].includes(status.code)) {
    return { ticket: status.data.ticket };
  }
  return ended(status);
};

/** 줄 서기 (API-07). 첫 시도는 합격 판정에 쓰므로 따로 적는다 */
const joinQueue = (api, index, lateMs) => {
  const first = api.issueTicket();
  record({
    t: index,
    late: lateMs,
    status: first.status,
    code: first.code,
    err: first.errorCode,
    ms: first.ms,
    number: first.data?.ticket?.number ?? null,
  });
  const result = sendUntilDone(api.issueTicket, REQUEST_TYPE.SAME_RESULT_CHANGE, first);
  if (result.ok && result.data?.ticket) return { ticket: result.data.ticket };
  return isOver() ? ended(result) : recheck(api);
};

/** 2초마다 현재 입장 번호(API-08)를 보고, 내 번호에 닿으면 입장(API-09)을 요청한다 */
const waitAndEnter = (api, ticket) => {
  let failures = 0;
  while (!isOver()) {
    const polledMs = Date.now();
    const polled = api.queueStatus();
    const current = polled.data?.currentEntryNumber;
    const isValid = polled.ok && Number.isInteger(current);
    pollOk.add(isValid);

    if (isValid && current >= ticket.number) {
      const entered = sendUntilDone(
        () => api.enter(ticket.ticketId),
        REQUEST_TYPE.SAME_RESULT_CHANGE,
      );
      const reservationId = reservationIdOf(entered);
      if (reservationId) return { reservationId };
      if (entered.ok && entered.data?.entryToken) return { entry: entered.data };
      // 차례가 아직이면 다음 조회에서 다시 요청한다. 그 밖에는 내 상태로 확인한다
      if (entered.code !== 'NOT_YOUR_TURN') return isOver() ? ended(entered) : recheck(api);
    }

    const elapsed = Date.now() - polledMs;
    const retryMs = isValid ? 0 : retryDelayMs(failures, polled, plan.front);
    failures = isValid ? 0 : failures + 1;
    pause(Math.max(plan.front.pollMs - elapsed, retryMs));
  }
  return { end: 'TIME_OVER' };
};

/** 고르게 나눠 고른다. 배정된 시간대가 마감이면 남은 첫 시간대 */
const chooseSlot = (timeSlots, index) => {
  const assigned = timeSlots[index % timeSlots.length];
  if (assigned.status === 'AVAILABLE') return assigned;
  return timeSlots.find((slot) => slot.status === 'AVAILABLE') ?? null;
};

/**
 * 예약을 한 번 제출한다 (API-12). 503은 같은 키로 다시 보내고, 결과를 모르면 API-06으로 확인한 뒤
 * 같은 키로만 다시 보낸다. 새 키는 쓰지 않는다 (docs/04-resilience.md 4절).
 */
const submit = (api, entryToken, submission) => {
  const send = () => api.reserve(entryToken, submission);
  const first = send();
  let result = sendUntilDone(send, REQUEST_TYPE.KEYED_CHANGE, first);
  let attempt = 0;
  while (!isOver()) {
    const isInProgress = result.code === 'REQUEST_IN_PROGRESS';
    const isNotStarted = result.code === 'ENTRY_NOT_STARTED';
    if (!isUncertain(result) && !isInProgress && !isNotStarted) break;
    if (isNotStarted) {
      sendUntilDone(() => api.startEntry(entryToken), REQUEST_TYPE.SAME_RESULT_CHANGE);
    }
    pause(retryDelayMs(attempt, null, plan.front));
    retries.add(1);
    attempt += 1;
    const reservationId = reservationIdOf(api.myStatus());
    if (reservationId) return { first, reservationId };
    // 처리 중이라는 답을 받은 다음 바퀴에는 다시 보내지 않고 확인만 한다
    result = isInProgress ? { kind: 'http', status: 500, code: null } : send();
  }
  return { first, result, reservationId: reservationIdOf(result) };
};

/** 예약 화면. 시간대 조회(API-11) → 제한 시간 시작(API-10) → 고르기 → 예약(API-12) */
const reserve = (api, entry, index) => {
  const { entryToken } = entry;
  const getSlots = () => sendUntilDone(
    () => api.timeSlots(entryToken),
    REQUEST_TYPE.FLOW_QUERY,
  );

  let slots = getSlots();
  const started = sendUntilDone(
    () => api.startEntry(entryToken),
    REQUEST_TYPE.SAME_RESULT_CHANGE,
  );
  if (!started.ok) return ended(started);

  let soldOutCount = 0;
  while (!isOver()) {
    if (!slots.ok) return { ...ended(slots), soldOutCount };
    pause(plan.thinkMinMs + Math.random() * (plan.thinkMaxMs - plan.thinkMinMs));
    const slot = chooseSlot(slots.data.timeSlots, index);
    if (!slot) return { end: 'POPUP_SOLD_OUT', soldOutCount };

    const done = submit(api, entryToken, { slotId: slot.slotId, key: crypto.randomUUID() });
    if (done.reservationId) {
      return {
        reservationId: done.reservationId,
        slotId: slot.slotId,
        reserveStatus: done.first.status,
        reserveMs: done.first.ms,
        soldOutCount,
      };
    }
    if (done.result.code !== 'SLOT_SOLD_OUT') return { ...ended(done.result), soldOutCount };
    // 방금 마감된 시간대. 다시 조회하고 새로 고른 제출은 새 키를 쓴다
    soldOutCount += 1;
    slots = getSlots();
  }
  return { end: 'TIME_OVER', soldOutCount };
};

export const setup = () => {
  if (now() >= plan.startMs) exec.test.abort('시작 시각이 지났다');
  if (accounts.length < plan.pc.count) exec.test.abort('계정이 모자란다');
};

const journey = () => {
  const local = exec.vu.idInTest - 1;
  // 사용자를 PC에 번갈아 배정한다. PC마다 10초 내내 고르게 보낸다
  const index = local * plan.pcCount + plan.pc.index - 1;
  const api = createApi(plan, accounts[local]);
  const dueMs = plan.startMs + Math.floor((index / plan.total) * plan.rampMs);
  pause(dueMs - now());

  let step = joinQueue(api, index, now() - dueMs);
  const ticketMs = now() - dueMs;
  // 내 상태로 다시 확인하면 대기로 돌아올 수 있다
  while (step.ticket && !isOver()) step = waitAndEnter(api, step.ticket);
  if (step.entry) step = { enteredMs: now() - plan.startMs, ...reserve(api, step.entry, index) };

  const doneMs = now() - plan.startMs;
  if (step.reservationId) api.reservation(step.reservationId);
  record({
    e: index,
    end: step.reservationId ? 'RESERVED' : step.end ?? 'TIME_OVER',
    reservationId: step.reservationId ?? null,
    slotId: step.slotId ?? null,
    reserveStatus: step.reserveStatus ?? null,
    reserveMs: step.reserveMs ?? null,
    soldOutCount: step.soldOutCount ?? 0,
    ticketMs,
    enteredMs: step.enteredMs ?? null,
    doneMs,
  });
};

export default journey;

export const handleSummary = (data) => {
  const metrics = Object.fromEntries(Object.entries(data.metrics)
    .filter(([name]) => /^(lt_|data_|http_reqs|vus_max|iterations)/.test(name))
    .map(([name, metric]) => [name, metric.values]));
  return { [`${__ENV.LT_OUT}/summary.json`]: JSON.stringify(metrics, null, 2) };
};
