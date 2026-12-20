import { ref, watch } from 'vue';

/**
 * 화면 조회가 실패해 "불러오지 못했어요"(LoadFailed)를 보여준 뒤, 다시 시도하는 동안에도 그 안내를 남긴다.
 * vue-query는 다시 조회를 시작하면 실패 상태를 지우므로, 그대로 두면 응답이 올 때까지 빈 화면이 된다.
 * 받은 내용이 생기면 지운다.
 * @param {{ isError: import('vue').Ref<boolean>, data: import('vue').Ref<unknown> }} query
 *   useQuery의 결과
 * @returns {import('vue').Ref<boolean>}
 */
export const useLoadFailed = ({ isError, data }) => {
  const failed = ref(isError.value);
  watch(isError, (value) => {
    if (value) failed.value = true;
  });
  watch(data, (value) => {
    if (value !== undefined) failed.value = false;
  });
  return failed;
};
