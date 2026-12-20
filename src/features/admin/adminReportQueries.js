import { toValue } from 'vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { dataWithCode } from '@/shared/api/queryData.js';
import { ADMIN_REPORT_POLL_MS, PAGE_SIZE } from '@/shared/config.js';
import { ADMIN_API, getReport, getReports } from './adminReportApi.js';
import { hasAnalyzing } from './adminReportFormat.js';

// 관리자 리포트의 조회 훅 (docs/02-screens.md FN-15). queryKey에는 ref를 그대로 넣는다 (CLAUDE.md 규칙 11).
// 화면 조회라 실패해도 자동으로 다시 조회하지 않는다 (queryClient 기본값).
// AI 해석이 끝나지 않은 리포트가 있을 때만 ADMIN_REPORT_POLL_MS마다 다시 조회한다.
// 다시 조회가 실패해도 vue-query가 받은 값을 지우지 않으므로 보던 목록과 표는 남는다.

/** 리포트 목록의 캐시 키 앞부분. 만들기에 성공하거나 결과를 모르면 이 키로 지운다 */
export const ADMIN_REPORTS_KEY = 'admin-reports';

/** 리포트 상세의 캐시 키 앞부분 */
export const ADMIN_REPORT_KEY = 'admin-report';

/**
 * ADMIN-01 리포트 목록. 다음 페이지를 받는 동안 보던 페이지를 그대로 보여준다.
 * @param {import('vue').MaybeRefOrGetter<number>} page 1부터 (주소의 ?page=)
 */
export const useReports = (page) => useQuery({
  queryKey: [ADMIN_REPORTS_KEY, page],
  queryFn: ({ signal }) => getReports(
    { page: toValue(page) - 1, size: PAGE_SIZE },
    { signal },
  ).then(dataWithCode(ADMIN_API.REPORT_LIST, 'ADMIN_REPORT_LIST')),
  placeholderData: keepPreviousData,
  refetchInterval: (query) => {
    const items = query.state.data?.items;
    return Array.isArray(items) && hasAnalyzing(items) ? ADMIN_REPORT_POLL_MS : false;
  },
});

/**
 * ADMIN-03 리포트 상세. 다시 열어도 AI를 부르지 않는다 (서버가 저장한 값을 준다).
 * @param {import('vue').MaybeRefOrGetter<string>} reportId
 */
export const useReport = (reportId) => useQuery({
  queryKey: [ADMIN_REPORT_KEY, reportId],
  queryFn: ({ signal }) => getReport(toValue(reportId), { signal })
    .then(dataWithCode(ADMIN_API.REPORT_DETAIL, 'ADMIN_REPORT_DETAIL')),
  refetchInterval: (query) => {
    const report = query.state.data;
    return report && hasAnalyzing([report]) ? ADMIN_REPORT_POLL_MS : false;
  },
});
