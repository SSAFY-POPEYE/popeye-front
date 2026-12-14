import { computed, ref } from 'vue';
import { defineStore } from 'pinia';

// 입장 정보 (docs/04-resilience.md 6·7절, 06-open-questions A-3).
// 입장(API-09)으로 받은 입장 토큰을 메모리에만 둔다. 새로고침하면 사라지고, 그때는 API-06이 다시 준다.
// 대기 화면(features/queue)이 저장하고 예약 화면(features/reservation)이 쓴다. 두 기능 폴더가
// 서로 부르지 않게 shared에 둔다. X-Entry-Token 헤더는 http.js가 이 값으로 붙인다 (app/authGuard.js).

export const useEntryStore = defineStore('entry', () => {
  /** @type {import('vue').Ref<string|null>} */
  const popupId = ref(null);
  /** @type {import('vue').Ref<import('@/shared/api/endpoints.js').Entry|null>} */
  const entry = ref(null);

  /** 불투명한 문자열. 내용을 해석하지 않는다 */
  const entryToken = computed(() => entry.value?.entryToken ?? null);

  /**
   * 입장 응답(API-09의 data)이나 API-06의 entry를 저장한다.
   * @param {string} forPopupId
   * @param {import('@/shared/api/endpoints.js').Entry} value
   */
  const save = (forPopupId, value) => {
    popupId.value = forPopupId;
    entry.value = value;
  };

  const clear = () => {
    popupId.value = null;
    entry.value = null;
  };

  return {
    popupId,
    entry,
    entryToken,
    save,
    clear,
  };
});
