// 대기 화면의 숫자 표시 (docs/02-screens.md FN-06, docs/04-resilience.md 6절).

const NUMBER_FORMAT = new Intl.NumberFormat('ko-KR');

/**
 * @param {number} value
 * @returns {string} 14,382
 */
export const formatNumber = (value) => NUMBER_FORMAT.format(value);

/**
 * 내 차례까지 남은 번호 수. 실제 대기 인원이나 예상 시간이 아니다.
 * @param {number} myNumber
 * @param {number} currentEntryNumber
 */
export const numbersAhead = (myNumber, currentEntryNumber) => {
  return Math.max(0, myNumber - currentEntryNumber);
};

/**
 * 진행 막대의 값(0~100). 이 화면에 처음 들어왔을 때의 현재 입장 번호를 시작점으로 한다 (꾸밈).
 * @param {number|null} startNumber
 * @param {number} currentEntryNumber
 * @param {number} myNumber
 */
export const progressPercent = (startNumber, currentEntryNumber, myNumber) => {
  if (startNumber === null || myNumber <= startNumber) {
    return currentEntryNumber >= myNumber ? 100 : 0;
  }
  return ((currentEntryNumber - startNumber) / (myNumber - startNumber)) * 100;
};
