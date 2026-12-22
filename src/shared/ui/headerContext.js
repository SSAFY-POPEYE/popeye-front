import {
  getCurrentScope,
  onScopeDispose,
  readonly,
  ref,
  shallowRef,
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
 * 로고를 눌러 나가려 할 때 물을 내용 (FocusLeaveDialog). stayText는 "나가기" 반대쪽 버튼의 글이다.
 * @typedef {{ description: string, stayText: string }} LeaveQuestion
 */

/** @type {import('vue').ShallowRef<LeaveQuestion|null>} */
const question = shallowRef(null);

/** AppHeader가 읽는다. null이면 묻지 않고 로고는 보통 링크다 */
export const leaveQuestion = readonly(question);

/**
 * 나갈 때 물을 내용을 정한다. null이면 묻지 않는다. 화면을 떠나면 지운다.
 * 이동을 막는 것이 아니라 로고를 눌렀을 때만 묻는다. onBeforeRouteLeave로 막으면 차례가 와서 자동으로
 * 예약 화면에 들어가는 이동까지 막힌다.
 * @param {import('vue').MaybeRefOrGetter<LeaveQuestion|null>} source
 */
export const useLeaveQuestion = (source) => {
  // 이 화면이 마지막으로 정한 값. 떠날 때 다음 화면이 이미 정한 값은 지우지 않는다
  const own = { question: null };
  watch(() => toValue(source), (value) => {
    own.question = value;
    question.value = value;
  }, { immediate: true });
  if (getCurrentScope()) {
    onScopeDispose(() => {
      if (question.value === own.question) question.value = null;
    });
  }
};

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
