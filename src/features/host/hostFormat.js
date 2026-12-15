import { displayStatus } from '@/features/popup/popupStatus.js';

// 팝업 관리 화면의 표시 (docs/02-screens.md FN-12·FN-13).

/** 운영이 끝난 팝업. API-16·17에만 온다. 문구는 01-overview 용어 (06-open-questions F-61) */
const ENDED_STATUS = Object.freeze({ status: 'ENDED', label: '운영 종료', tone: 'muted' });

/**
 * 보여줄 상태. 운영 종료 말고는 공개 화면과 같다 (서버 시각이 오픈 시각을 지났으면 "예약 중").
 * @param {{ status: string, bookingOpensAt: string }} popup
 * @param {number} serverNowMs
 * @returns {{ status: string, label: string, tone: string } | null}
 */
export const hostStatus = (popup, serverNowMs) => {
  return popup.status === 'ENDED' ? ENDED_STATUS : displayStatus(popup, serverNowMs);
};

/**
 * 한 시간대에 실제로 오는 최대 인원. 정원은 예약 건수라 "정원 × (1 + 최대 동반 인원)"이다 (FN-13).
 * @param {number} capacity
 * @param {number} maxCompanions
 * @returns {number}
 */
export const maxVisitors = (capacity, maxCompanions) => capacity * (1 + maxCompanions);
