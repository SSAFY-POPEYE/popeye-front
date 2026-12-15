import {
  getCurrentScope,
  onScopeDispose,
  readonly,
  ref,
  toValue,
  watch,
} from 'vue';
import { useQueryClient } from '@tanstack/vue-query';
import { popupDetailQuery } from '@/shared/api/queryData.js';

// 대기·예약 화면(route.meta.focus)의 머리말 오른쪽에 보여줄 글 (시안 QueueWaiting).
// 화면이 정하고 AppHeader가 보여준다. 화면을 떠나면 지운다.

const context = ref('');

/** AppHeader가 읽는다 */
export const headerContext = readonly(context);

/**
 * 머리말에 팝업 이름을 보여준다. 상세에서 받아 둔 조회 결과(['popup', popupId], 값은 API-04의 data)를
 * 먼저 쓰고, 없을 때만(새로고침, 주소 직접 입력) API-04를 한 번 부른다. 실패하면 이름 없이 둔다.
 * 오픈 순간에 상세에서 넘어오면 요청을 더 보내지 않는다. 같은 캐시를 쓰는 화면(예약 화면)이
 * 함께 부르면 요청 한 건을 나눠 쓴다.
 * @param {import('vue').MaybeRefOrGetter<string>} popupId
 */
export const usePopupHeader = (popupId) => {
  const queryClient = useQueryClient();

  const show = async (id) => {
    const cachedName = queryClient.getQueryData(['popup', id])?.name;
    context.value = typeof cachedName === 'string' ? cachedName : '';
    if (context.value) return;
    try {
      const data = await queryClient.fetchQuery({ ...popupDetailQuery(id), staleTime: Infinity });
      if (typeof data?.name === 'string' && toValue(popupId) === id) context.value = data.name;
    } catch {
      // 이름은 꾸밈이다. 다시 부르지 않는다
    }
  };

  watch(() => toValue(popupId), show, { immediate: true });
  if (getCurrentScope()) {
    onScopeDispose(() => {
      context.value = '';
    });
  }
};
