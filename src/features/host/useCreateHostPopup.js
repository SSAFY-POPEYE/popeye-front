import {
  computed,
  getCurrentScope,
  onScopeDispose,
  readonly,
  ref,
} from 'vue';
import { useRouter } from 'vue-router';
import { useQueryClient } from '@tanstack/vue-query';
import { API, createHostPopup } from '@/shared/api/endpoints.js';
import { ERROR_ACTION, UNKNOWN_ERROR_MESSAGE, resolveError } from '@/shared/api/errors.js';
import { isRetryableFor, retryUntilDone } from '@/shared/api/retryPolicy.js';
import { useFailureNotice } from '@/shared/ui/failureNotice.js';
import { HOST_POPUPS_KEY } from './hostQueries.js';

// 팝업 등록 제출 (docs/02-screens.md FN-13, docs/04-resilience.md 4절 "팝업 등록").
// 키가 필요한 변경이다. 등록 버튼을 누를 때 키를 만들고, 입력을 고치기 전까지 같은 키를 쓴다.
// 503은 처리 전에 거절한 것이라 같은 키로 자동으로 다시 보낸다. 시간 초과처럼 결과를 모르는 실패는
// 다시 보내지 않고 목록에서 확인하게 안내한다. 새 키로 다시 보내지 않는다 (CLAUDE.md 규칙 5).

/** 503으로 다시 보내는 동안 (시안 LoginBusy와 같은 문구, F-16) */
const RETRYING_NOTICE = Object.freeze({
  tone: 'warning',
  title: '접속이 많아 다시 시도하고 있어요',
  description: '화면을 그대로 두세요.',
});

/** 결과를 모를 때 (명세 문구) */
export const UNCERTAIN_MESSAGE = '등록 결과를 확인하지 못했어요. 목록에서 확인해 주세요';

// 서버가 처리했는지 알 수 없는 실패. 503은 자동으로 다시 보내므로 여기 오지 않는다
const isUncertain = (error) => error?.kind === 'timeout'
  || error?.kind === 'network'
  || (error?.kind === 'http' && error.status >= 500)
  || error?.code === 'REQUEST_IN_PROGRESS';

export const useCreateHostPopup = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const failure = useFailureNotice('');

  const busy = ref(false);
  /** 결과를 모른 채 끝났다. 목록에서 확인하게 안내한다 */
  const uncertain = ref(false);
  /** 칸에 붙일 수 없는 실패 문구 */
  const failureMessage = ref('');
  /** 등록에 성공해 관리 상세로 옮기는 중이다. 등록 화면은 이때 나가기를 묻지 않는다 (06 F-82) */
  const created = ref(false);

  // 이번 입력의 키. 입력을 고치면 discardKey로 버린다
  const pending = { key: null, controller: null };
  if (getCurrentScope()) onScopeDispose(() => pending.controller?.abort());

  /** 입력이 바뀌었다. 다음 등록은 새 키로 보낸다 */
  const discardKey = () => {
    pending.key = null;
  };

  // 목록에서 확인하게 하므로 관리 목록과 공개 목록을 새로 받게 한다
  const refreshLists = () => {
    queryClient.invalidateQueries({ queryKey: [HOST_POPUPS_KEY] });
    queryClient.invalidateQueries({ queryKey: ['popups'] });
  };

  const showUncertain = () => {
    uncertain.value = true;
    refreshLists();
  };

  /** 지금 보여줄 진행 안내. 오프라인이면 FN-11 안내, 다시 보내는 중이면 진행 문구 */
  const notice = computed(() => {
    if (failure.notice.value) return failure.notice.value;
    return failure.failing.value ? RETRYING_NOTICE : null;
  });

  /**
   * 등록한다. 누르기 전에 화면 검사를 통과한 본문만 넘긴다.
   * 서버가 입력을 거절하면 fieldErrors를 돌려준다. 그 밖에는 null.
   * @param {import('@/shared/api/endpoints.js').HostPopupBody} body
   * @returns {Promise<{ fieldErrors: { field: string, reason: string }[] } | null>}
   */
  const submit = async (body) => {
    if (busy.value) return null;
    // 누르는 순간 잠근다 (CLAUDE.md 규칙 2)
    busy.value = true;
    uncertain.value = false;
    failureMessage.value = '';
    pending.key ??= crypto.randomUUID();
    const idempotencyKey = pending.key;
    const controller = new AbortController();
    pending.controller = controller;
    const { signal } = controller;

    try {
      const response = await retryUntilDone(
        () => createHostPopup(body, { idempotencyKey }, { signal }),
        {
          shouldRetry: (error) => isRetryableFor(API.HOST_POPUP_CREATE.type, error),
          signal,
          onRetry: failure.markFailed,
        },
      );
      failure.markSucceeded();
      const popupId = response.data?.popupId;
      // 성공 code가 예상과 다르면 data를 믿지 않고 목록에서 확인하게 한다 (04 12절)
      if (response.code !== 'POPUP_CREATED' || typeof popupId !== 'string') {
        busy.value = false;
        showUncertain();
        return null;
      }
      pending.key = null;
      refreshLists();
      created.value = true;
      // 등록 화면으로 돌아오지 않게 replace (02 FN-13 "등록에 성공하면 팝업 관리 상세로")
      await router.replace({ name: 'host-popup-detail', params: { popupId } });
      return null;
    } catch (error) {
      if (signal.aborted) return null;
      failure.markSucceeded();
      busy.value = false;
      // 키는 그대로 둔다. 고치지 않고 다시 누르면 같은 키로 확인한다 (03-api API-15)
      if (isUncertain(error)) {
        showUncertain();
        return null;
      }
      const resolved = resolveError(error);
      // 401은 http.js의 onUnauthorized가 로그인 화면으로 보낸다
      if (resolved.action === ERROR_ACTION.GO_LOGIN) return null;
      if (resolved.action === ERROR_ACTION.SHOW_FIELD_ERRORS) {
        return { fieldErrors: Array.isArray(error.fieldErrors) ? error.fieldErrors : [] };
      }
      // IDEMPOTENCY_KEY_REUSED와 표에 없는 실패. 이 키는 다시 쓰지 않는다 (F-7)
      pending.key = null;
      failureMessage.value = resolved.message ?? UNKNOWN_ERROR_MESSAGE;
      return null;
    } finally {
      if (pending.controller === controller) pending.controller = null;
    }
  };

  return {
    busy: readonly(busy),
    uncertain: readonly(uncertain),
    failureMessage: readonly(failureMessage),
    created: readonly(created),
    notice,
    submit,
    discardKey,
  };
};
