import {
  computed,
  getCurrentScope,
  onScopeDispose,
  readonly,
  ref,
  toValue,
} from 'vue';
import { useQueryClient } from '@tanstack/vue-query';
import { ERROR_ACTION, UNKNOWN_ERROR_MESSAGE, resolveError } from '@/shared/api/errors.js';
import { isRetryableFor, retryUntilDone } from '@/shared/api/retryPolicy.js';
import { useFailureNotice } from '@/shared/ui/failureNotice.js';
import { ADMIN_API, FORBIDDEN_CODE, requestAiAnalysis } from './adminReportApi.js';
import { ADMIN_REPORTS_KEY, ADMIN_REPORT_KEY } from './adminReportQueries.js';

// AI 해석 다시 받기 (docs/02-screens.md FN-15). 같은 결과의 변경이다.
// 이미 해석하는 중이면 서버가 같은 응답을 주므로, 502·503·504·시간 초과·끊김은 같은 요청을 다시 보낸다.
// 성공하면 상세의 aiStatus를 ANALYZING으로 바꿔 끝날 때까지 다시 조회하게 한다 (adminReportQueries.js).

/** 다시 보내는 동안. 서버 거절과 연결 문제를 나눈다 (F-34와 같은 문구) */
const RETRYING_NOTICES = Object.freeze({
  busy: {
    tone: 'warning',
    title: '접속이 많아 다시 시도하고 있어요',
    description: '화면을 그대로 두세요.',
  },
  connection: {
    tone: 'warning',
    title: '다시 시도하고 있어요',
    description: '화면을 그대로 두세요.',
  },
});

const isConnectionError = (error) => error?.kind === 'timeout' || error?.kind === 'network';

/**
 * @param {import('vue').MaybeRefOrGetter<string>} reportId
 */
export const useRequestAiAnalysis = (reportId) => {
  const queryClient = useQueryClient();
  const failure = useFailureNotice('');

  const busy = ref(false);
  /** 다시 보내지 않는 실패의 문구 */
  const failureMessage = ref('');
  /** 서버가 관리자가 아니라고 했다. 화면은 "찾을 수 없는 페이지예요"를 그린다 (FN-14) */
  const forbidden = ref(false);
  const lastError = ref(null);

  const pending = { controller: null };
  if (getCurrentScope()) onScopeDispose(() => pending.controller?.abort());

  /** 지금 보여줄 진행 안내. 오프라인이면 FN-11 안내, 다시 보내는 중이면 진행 문구 */
  const notice = computed(() => {
    if (failure.notice.value) return failure.notice.value;
    if (!failure.failing.value) return null;
    return isConnectionError(lastError.value) ? RETRYING_NOTICES.connection : RETRYING_NOTICES.busy;
  });

  const refreshReport = () => {
    queryClient.invalidateQueries({ queryKey: [ADMIN_REPORT_KEY, toValue(reportId)] });
    queryClient.invalidateQueries({ queryKey: [ADMIN_REPORTS_KEY] });
  };

  // 받은 상세를 "분석 중"으로 바꾼다. 숫자 표는 그대로 두고, 해석만 비운다
  const markAnalyzing = () => {
    queryClient.setQueryData([ADMIN_REPORT_KEY, toValue(reportId)], (report) => {
      if (!report) return report;
      return {
        ...report,
        aiStatus: 'ANALYZING',
        ai: null,
        evidenceMismatch: false,
      };
    });
  };

  const request = async () => {
    if (busy.value) return;
    // 누르는 순간 잠근다 (CLAUDE.md 규칙 2)
    busy.value = true;
    failureMessage.value = '';
    const controller = new AbortController();
    pending.controller = controller;
    const { signal } = controller;

    try {
      const response = await retryUntilDone(
        () => requestAiAnalysis(toValue(reportId), { signal }),
        {
          shouldRetry: (error) => isRetryableFor(ADMIN_API.REPORT_AI_ANALYSIS.type, error),
          signal,
          onRetry: (error) => {
            lastError.value = error;
            failure.markFailed();
          },
        },
      );
      failure.markSucceeded();
      // 성공 code가 예상과 다르면 data를 믿지 않고 상세를 다시 받아 서버 상태를 본다 (04 12절)
      if (response.code === 'ADMIN_REPORT_AI_STARTED') markAnalyzing();
      refreshReport();
    } catch (error) {
      if (signal.aborted) return;
      failure.markSucceeded();
      if (error?.code === FORBIDDEN_CODE) {
        forbidden.value = true;
        return;
      }
      const resolved = resolveError(error);
      // 401은 http.js의 onUnauthorized가 로그인 화면으로 보낸다
      if (resolved.action === ERROR_ACTION.GO_LOGIN) return;
      // 없는 리포트(REPORT_NOT_FOUND)면 상세를 다시 받아 "찾을 수 없는 리포트예요"를 보여준다
      if (error?.code === 'REPORT_NOT_FOUND') {
        refreshReport();
        return;
      }
      failureMessage.value = resolved.message ?? UNKNOWN_ERROR_MESSAGE;
    } finally {
      if (pending.controller === controller) pending.controller = null;
      busy.value = false;
    }
  };

  return {
    busy: readonly(busy),
    failureMessage: readonly(failureMessage),
    forbidden: readonly(forbidden),
    notice,
    request,
  };
};
