// 팝업의 상태 표시와 오픈 여부 (docs/02-screens.md FN-03·FN-04, docs/03-api.md API-03·04).
// 서버가 준 status는 캐시된 참고값이다 (A-10). 버튼은 status가 아니라 서버 시각과 오픈 시각으로 정하고,
// 매진이어도 끄지 않는다. 실제로 줄을 설 수 있는지는 API-07이 판단한다.

/** status → 화면 표시. StatusBadge의 tone. ENDED는 API-16에만 오므로 여기 두지 않는다 */
export const POPUP_STATUS = Object.freeze({
  UPCOMING: { label: '예약 예정', tone: 'neutral' },
  OPEN: { label: '예약 중', tone: 'primary' },
  SOLD_OUT: { label: '매진', tone: 'muted' },
});

/**
 * 서버 시각으로 예약이 열렸는가. 오픈 시각을 읽을 수 없으면 열린 것으로 본다
 * (버튼을 잠그지 않는다. 최종 판단은 API-07의 응답이다).
 * @param {string} bookingOpensAt ISO 8601
 * @param {number} serverNowMs serverClock.now()
 * @returns {boolean}
 */
export const isBookingOpen = (bookingOpensAt, serverNowMs) => {
  const opensAtMs = Date.parse(bookingOpensAt);
  return Number.isNaN(opensAtMs) || serverNowMs >= opensAtMs;
};

/**
 * 보여줄 상태. 서버가 UPCOMING을 줬어도 서버 시각이 오픈 시각을 지났으면 "예약 중"으로 보여준다.
 * 모르는 status면 null (표시하지 않는다).
 * @param {{ status: string, bookingOpensAt: string }} popup
 * @param {number} serverNowMs
 * @returns {{ status: string, label: string, tone: string } | null}
 */
export const displayStatus = (popup, serverNowMs) => {
  const status = popup.status === 'UPCOMING' && isBookingOpen(popup.bookingOpensAt, serverNowMs)
    ? 'OPEN'
    : popup.status;
  const entry = POPUP_STATUS[status];
  return entry ? { status, ...entry } : null;
};
