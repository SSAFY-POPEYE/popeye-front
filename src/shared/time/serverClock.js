import { REQUEST_TYPE, isRetryableFor, retryUntilDone } from '@/shared/api/retryPolicy.js';

// 서버 시각 (docs/04-resilience.md 5절). 기기 시계를 믿지 않는다 (CLAUDE.md 규칙 6).
// 서버 시각 표본 하나와 단조 시계(performance.now)로 지금의 서버 시각을 계산한다.
// Pinia에 두지 않는다. http.js가 컴포넌트 밖에서 표본을 넣기 때문이다.

/**
 * @param {Object} [deps] 테스트에서 시계를 바꿔 끼운다
 * @param {() => number} [deps.perfNow] 단조 시계
 * @param {() => number} [deps.deviceNow] 기기 시계. 서버 시각을 한 번도 받지 못했을 때만 쓴다
 */
export const createServerClock = ({
  perfNow = () => performance.now(),
  deviceNow = () => Date.now(),
} = {}) => {
  /** @type {{ serverMs: number, perf: number } | null} */
  let base = null;
  /** @type {Promise<void> | null} */
  let syncing = null;

  /**
   * 서버 시각 표본을 넣는다. 왕복 시간의 절반을 더한다. 마지막에 받은 표본을 쓴다.
   * @param {string} serverTime ISO 8601
   * @param {number} sentAtPerf 요청을 보낸 때의 perfNow()
   * @param {number} receivedAtPerf 응답을 받은 때의 perfNow()
   */
  const observe = (serverTime, sentAtPerf, receivedAtPerf) => {
    const serverMs = Date.parse(serverTime);
    if (Number.isNaN(serverMs)) return;
    base = { serverMs: serverMs + (receivedAtPerf - sentAtPerf) / 2, perf: receivedAtPerf };
  };

  /**
   * 지금의 서버 시각(밀리초). 서버 시각을 받기 전에는 기기 시계를 쓴다
   * (06-open-questions C-6. 오픈 여부의 최종 판단은 API-07 응답이다).
   * @returns {number}
   */
  const now = () => (base ? base.serverMs + (perfNow() - base.perf) : deviceNow());

  /** 서버 시각을 한 번이라도 받았는가 */
  const isSynced = () => base !== null;

  /**
   * API-05로 다시 맞춘다. 실패하면 화면을 막지 않고 조용히 다시 시도한다.
   * 이미 맞추는 중이면 그 작업을 같이 기다린다.
   * @param {() => Promise<{ data: { serverTime: string } }>} fetchServerTime
   * @returns {Promise<void>}
   */
  const sync = (fetchServerTime) => {
    if (syncing) return syncing;
    syncing = retryUntilDone(async () => {
      const sentAt = perfNow();
      const { data } = await fetchServerTime();
      observe(data.serverTime, sentAt, perfNow());
    }, {
      shouldRetry: (error) => isRetryableFor(REQUEST_TYPE.FLOW_QUERY, error),
    })
      // 다시 보내지 않는 실패는 넘긴다. 다음 계기(탭 복귀, 재접속)에 다시 맞춘다
      .catch(() => {})
      .finally(() => {
        syncing = null;
      });
    return syncing;
  };

  /**
   * 지금 맞추고, 탭으로 돌아올 때와 연결이 돌아올 때 다시 맞춘다.
   * @param {() => Promise<{ data: { serverTime: string } }>} fetchServerTime
   * @returns {() => void} 멈추는 함수
   */
  const startAutoSync = (fetchServerTime) => {
    const resync = () => {
      sync(fetchServerTime);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') resync();
    };
    resync();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', resync);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', resync);
    };
  };

  return {
    now,
    observe,
    isSynced,
    sync,
    startAutoSync,
  };
};

/** 앱 전체가 쓰는 서버 시계. 화면 코드는 Date.now() 대신 serverClock.now()를 쓴다. */
export const serverClock = createServerClock();
