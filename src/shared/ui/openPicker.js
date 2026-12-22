const PICKER_TYPES = ['date', 'time'];

/**
 * 날짜·시각 칸의 어디를 눌러도 브라우저의 달력(시각 고르기) 창을 연다. 입력의 @click에 붙인다.
 * date·time이 아닌 칸, 잠긴 칸(fieldset으로 잠근 것 포함), 읽기 전용 칸에서는 아무 일도 하지 않는다.
 * 초점(focus)에는 붙이지 않는다. Tab으로 옮겨 온 사람의 키보드 입력을 창이 가린다.
 * @param {MouseEvent} event
 */
export const openPicker = (event) => {
  const input = event.currentTarget;
  if (!PICKER_TYPES.includes(input.type)) return;
  if (input.readOnly || input.matches(':disabled')) return;

  try {
    input.showPicker();
    // 칸 안의 달력 아이콘은 클릭의 기본 동작으로 창을 여닫는다.
    // 막지 않으면 방금 연 창을 닫는 브라우저가 있다 (Firefox)
    event.preventDefault();
  } catch {
    // 지원하지 않거나 브라우저가 거절했다. 기본 동작(아이콘을 눌러 열기, 직접 입력)에 맡긴다
  }
};
