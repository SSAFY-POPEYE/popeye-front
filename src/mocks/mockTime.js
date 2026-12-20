// 가짜 서버가 시각을 쓰는 모양. 한국 시간대로 '2026-12-13T17:45:00.123+09:00'처럼 만든다.

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/**
 * @param {number} ms
 * @returns {string}
 */
export const toKstIso = (ms) => `${new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 23)}+09:00`;
