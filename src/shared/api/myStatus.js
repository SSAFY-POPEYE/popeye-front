// 예약자의 상태 7개 → 보낼 화면 (docs/02-screens.md 3절, docs/03-api.md API-06).
// 새로고침, 뒤로 가기, 주소 직접 입력은 모두 API-06의 code로 화면을 정한다 (CLAUDE.md 규칙 10).
// features/queue와 features/reservation이 같이 쓰므로 shared에 둔다.

const popupDetail = (popupId) => ({ name: 'popup-detail', params: { popupId } });
const queue = (popupId) => ({ name: 'queue', params: { popupId } });
const reserve = (popupId) => ({ name: 'reserve', params: { popupId } });

/**
 * code → 화면. location이 null을 돌려주면 응답의 data를 믿을 수 없다는 뜻이다.
 * enter: 대기 화면에서 바로 입장(API-09)을 요청한다.
 * notice: 보낸 화면에서 보여줄 안내 (errors.js의 code).
 */
export const MY_STATUS = Object.freeze({
  /** 번호표가 없음 */
  NOT_QUEUED: { location: popupDetail },
  /** 번호표가 있고, 차례가 오지 않음 */
  QUEUE_WAITING: { location: queue },
  /** 차례가 온 지 3분 이내이고, 입장하지 않음 */
  QUEUE_READY: { location: queue, enter: true },
  /** 입장하지 않고 차례가 온 지 3분이 지남. 대기 화면에서 안내와 다시 줄 서기 버튼 */
  TURN_MISSED: { location: queue, notice: 'TURN_MISSED' },
  /** 입장했고 5분이 끝나지 않음 (5분이 아직 시작 전이어도 같음) */
  ENTRY_GRANTED: { location: reserve },
  /** 예약하지 않고 5분이 지남. 확정 예약이 있으면 서버가 RESERVATION_CONFIRMED를 준다 */
  ENTRY_EXPIRED: { location: popupDetail, notice: 'ENTRY_EXPIRED' },
  /** 확정된 예약이 있음 */
  RESERVATION_CONFIRMED: {
    location: (popupId, data) => (typeof data?.reservationId === 'string'
      ? { name: 'reservation-complete', params: { reservationId: data.reservationId } }
      : null),
  },
});

/**
 * @typedef {Object} ResolvedMyStatus
 * @property {string|null} code
 * @property {boolean} known 표에 있는 code이고 data를 믿을 수 있는가
 * @property {boolean} enter 바로 입장을 요청하는가
 * @property {string|null} notice
 * @property {{ name: string, params: Record<string, string> }} location router.replace에 넘긴다
 */

/**
 * API-06 응답으로 보낼 화면을 고른다. 모르는 code이거나 data가 모자라면 팝업 상세로 보낸다
 * (제안. 06-open-questions F).
 * @param {{ code: string|null, data: import('./endpoints.js').MyStatusData|null }} response
 * @param {string} popupId
 * @returns {ResolvedMyStatus}
 */
export const resolveMyStatus = (response, popupId) => {
  const code = typeof response?.code === 'string' ? response.code : null;
  const entry = code ? MY_STATUS[code] : undefined;
  const location = entry?.location(popupId, response?.data) ?? null;
  if (!entry || !location) {
    if (import.meta.env.DEV) {
      console.warn('[myStatus] 처리할 수 없는 API-06 응답', { code });
    }
    return {
      code,
      known: false,
      enter: false,
      notice: null,
      location: popupDetail(popupId),
    };
  }
  return {
    code,
    known: true,
    enter: entry.enter === true,
    notice: entry.notice ?? null,
    location,
  };
};
