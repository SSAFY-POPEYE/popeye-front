import {
  computed,
  getCurrentScope,
  onScopeDispose,
  readonly,
  ref,
} from 'vue';
import { useRouter } from 'vue-router';
import { useQueryClient } from '@tanstack/vue-query';
import { ERROR_ACTION, UNKNOWN_ERROR_MESSAGE, resolveError } from '@/shared/api/errors.js';
import { isRetryableFor, retryUntilDone } from '@/shared/api/retryPolicy.js';
import { useFailureNotice } from '@/shared/ui/failureNotice.js';
import { ADMIN_API, FORBIDDEN_CODE, createReport } from './adminReportApi.js';
import { ADMIN_REPORTS_KEY } from './adminReportQueries.js';

// 리포트 만들기 제출 (docs/02-screens.md FN-15). 팝업 등록(useCreateHostPopup.js)과 같은 구조다.
// 키가 필요한 변경이다. 만들기 버튼을 누를 때 키를 만들고, 입력을 고치기 전까지 같은 키를 쓴다.
// 503은 처리 전에 거절한 것이라 같은 키로 자동으로 다시 보낸다. 시간 초과처럼 결과를 모르는 실패는
// 다시 보내지 않고 목록에서 확인하게 안내한다. 새 키로 다시 보내지 않는다 (CLAUDE.md 규칙 5).

/** 503으로 다시 보내는 동안 (시안 LoginBusy와 같은 문구, F-16) */
const RETRYING_NOTICE = Object.freeze({
  tone: 'warning',
  title: '접속이 많아 다시 시도하고 있어요',
  description: '화면을 그대로 두세요.',
});

/** 만들기가 끝나지 않았을 때 화면이 보여줄 것 */
export const CREATE_OUTCOME = Object.freeze({
  /** 결과를 모른다. 목록에서 확인하게 한다 (새로 쓴 문구) */
  UNCERTAIN: 'uncertain',
  /** 그 구간에 지표가 없다. 구간을 다시 고른다 (명세 문구) */
  NO_METRICS: 'no-metrics',
  /** 모니터링이 응답하지 않았다. 같은 키로 다시 시도한다 (명세 문구) */
  METRICS_DOWN: 'metrics-down',
  /** 그 밖의 실패. "처리하지 못했어요"(F-7) */
  FAILED: 'failed',
});

const OUTCOME_MESSAGE = Object.freeze({
  [CREATE_OUTCOME.UNCERTAIN]: '만들기 결과를 확인하지 못했어요. 목록에서 확인해 주세요',
  [CREATE_OUTCOME.NO_METRICS]: '이 구간에는 기록이 없어요',
  [CREATE_OUTCOME.METRICS_DOWN]: '지표를 불러오지 못했어요',
});

// 서버가 처리했는지 알 수 없는 실패. 503은 자동으로 다시 보내므로 여기 오지 않는다.
// METRICS_UNAVAILABLE은 서버가 만들지 않았다고 알려 준 실패라 여기 넣지 않는다
const isUncertain = (error) => error?.kind === 'timeout'
  || error?.kind === 'network'
  || (error?.kind === 'http' && error.status >= 500 && error.code !== 'METRICS_UNAVAILABLE')
  || error?.code === 'REQUEST_IN_PROGRESS';

export const useCreateAdminReport = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const failure = useFailureNotice('');

  const busy = ref(false);
  /** @type {import('vue').Ref<{ kind: string, message: string } | null>} */
  const outcome = ref(null);
  /** 서버가 관리자가 아니라고 했다. 화면은 "찾을 수 없는 페이지예요"를 그린다 (FN-14) */
  const forbidden = ref(false);

  // 이번 입력의 키. 입력을 고치면 discardKey로 버린다
  const pending = { key: null, controller: null };
  if (getCurrentScope()) onScopeDispose(() => pending.controller?.abort());

  /** 입력이 바뀌었다. 다음 만들기는 새 키로 보낸다. 지난 결과 안내도 지운다 */
  const discardKey = () => {
    pending.key = null;
    if (!busy.value) outcome.value = null;
  };

  const show = (kind, message = OUTCOME_MESSAGE[kind]) => {
    outcome.value = { kind, message };
  };

  // 목록에서 확인하게 하므로 목록을 새로 받게 한다
  const refreshList = () => {
    queryClient.invalidateQueries({ queryKey: [ADMIN_REPORTS_KEY] });
  };

  /** 지금 보여줄 진행 안내. 오프라인이면 FN-11 안내, 다시 보내는 중이면 진행 문구 */
  const notice = computed(() => {
    if (failure.notice.value) return failure.notice.value;
    return failure.failing.value ? RETRYING_NOTICE : null;
  });

  /**
   * 만든다. 누르기 전에 화면 검사를 통과한 본문만 넘긴다.
   * 서버가 입력을 거절하면 fieldErrors를 돌려준다. 그 밖에는 null.
   * @param {import('./adminReportApi.js').ReportCreateBody} body
   * @returns {Promise<{ fieldErrors: { field: string, reason: string }[] } | null>}
   */
  const submit = async (body) => {
    if (busy.value) return null;
    // 누르는 순간 잠근다 (CLAUDE.md 규칙 2)
    busy.value = true;
    outcome.value = null;
    pending.key ??= crypto.randomUUID();
    const idempotencyKey = pending.key;
    const controller = new AbortController();
    pending.controller = controller;
    const { signal } = controller;

    try {
      const response = await retryUntilDone(
        () => createReport(body, { idempotencyKey }, { signal }),
        {
          shouldRetry: (error) => isRetryableFor(ADMIN_API.REPORT_CREATE.type, error),
          signal,
          onRetry: failure.markFailed,
        },
      );
      failure.markSucceeded();
      const reportId = response.data?.reportId;
      refreshList();
      // 성공 code가 예상과 다르면 data를 믿지 않고 목록에서 확인하게 한다 (04 12절)
      if (response.code !== 'ADMIN_REPORT_CREATED' || typeof reportId !== 'string') {
        busy.value = false;
        show(CREATE_OUTCOME.UNCERTAIN);
        return null;
      }
      pending.key = null;
      // 목록으로 돌아오면 만든 리포트가 "분석 중"으로 보인다
      await router.push({ name: 'admin-report-detail', params: { reportId } });
      return null;
    } catch (error) {
      if (signal.aborted) return null;
      failure.markSucceeded();
      busy.value = false;
      // 키는 그대로 둔다. 고치지 않고 다시 누르면 같은 키로 확인한다
      if (isUncertain(error)) {
        refreshList();
        show(CREATE_OUTCOME.UNCERTAIN);
        return null;
      }
      if (error?.code === 'METRICS_UNAVAILABLE') {
        show(CREATE_OUTCOME.METRICS_DOWN);
        return null;
      }
      if (error?.code === FORBIDDEN_CODE) {
        forbidden.value = true;
        return null;
      }
      const resolved = resolveError(error);
      // 401은 http.js의 onUnauthorized가 로그인 화면으로 보낸다
      if (resolved.action === ERROR_ACTION.GO_LOGIN) return null;
      if (resolved.action === ERROR_ACTION.SHOW_FIELD_ERRORS) {
        return { fieldErrors: Array.isArray(error.fieldErrors) ? error.fieldErrors : [] };
      }
      // 그 구간에는 다시 보내도 결과가 같다. 구간을 고치면 새 키로 보낸다
      pending.key = null;
      if (error?.code === 'REPORT_NO_METRICS') {
        show(CREATE_OUTCOME.NO_METRICS);
        return null;
      }
      // IDEMPOTENCY_KEY_REUSED와 표에 없는 실패 (F-7)
      show(CREATE_OUTCOME.FAILED, resolved.message ?? UNKNOWN_ERROR_MESSAGE);
      return null;
    } finally {
      if (pending.controller === controller) pending.controller = null;
    }
  };

  return {
    busy: readonly(busy),
    outcome: readonly(outcome),
    forbidden: readonly(forbidden),
    notice,
    submit,
    discardKey,
  };
};
