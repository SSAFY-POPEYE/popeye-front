<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { formatDateTime } from '@/shared/time/kst.js';
import EmptyState from '@/shared/ui/EmptyState.vue';
import LoadFailed from '@/shared/ui/LoadFailed.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import PageNav from '@/shared/ui/PageNav.vue';
import PageNotFound from '@/shared/ui/PageNotFound.vue';
import StatusBadge from '@/shared/ui/StatusBadge.vue';
import { usePausedNotice } from '@/shared/ui/failureNotice.js';
import { useLoadFailed } from '@/shared/ui/loadFailed.js';
import AdminReportCreateForm from './AdminReportCreateForm.vue';
import { FORBIDDEN_CODE } from './adminReportApi.js';
import { formatReportRange, reportBadge } from './adminReportFormat.js';
import { useReports } from './adminReportQueries.js';

// FN-15 관리자 리포트 목록과 만들기 (docs/02-screens.md). 시안이 없어 팝업 관리(HostList)의 표를 따른다.
// 지난 리포트를 다시 열 수 있다. 다시 열 때는 AI를 부르지 않는다.
// 화면 조회라 실패해도 자동으로 다시 조회하지 않는다. AI 해석이 끝나지 않은 리포트가 있으면
// 끝날 때까지 다시 조회한다 (adminReportQueries.js).

const COLUMNS = ['메모', '구간', '만든 시각', '상태'];
const HEAD_CLASS = 'border-b border-border bg-surface-sub px-4 py-3 text-left text-[13px]'
  + ' font-semibold whitespace-nowrap text-text-muted';
const CELL_CLASS = 'border-b border-border p-4 text-[15px] whitespace-nowrap';
const SECTION_TITLE_CLASS = 'text-xl leading-[1.35] font-bold tracking-[-0.01em]';

const route = useRoute();

/** 주소의 ?page=N (1부터). 숫자가 아니거나 1보다 작으면 1쪽 */
const page = computed(() => {
  const value = Number.parseInt(String(route.query.page ?? ''), 10);
  return Number.isInteger(value) && value >= 1 ? value : 1;
});

const reports = useReports(page);
const {
  data,
  error,
  isFetching,
  isPlaceholderData,
  refetch,
} = reports;
const loadFailed = useLoadFailed(reports);
// 연결이 끊겨 이 쪽의 목록을 받지 못하고 멈춰 있으면 오프라인 안내 (FN-11, F-57)
const offlineNotice = usePausedNotice(reports);

// 서버가 관리자가 아니라고 하면 관리자 화면이 있다는 것도 알리지 않는다 (FN-14)
const createForbidden = ref(false);
const forbidden = computed(() => createForbidden.value || error.value?.code === FORBIDDEN_CODE);

const items = computed(() => (Array.isArray(data.value?.items) ? data.value.items : []));
const totalPages = computed(() => data.value?.totalPages ?? 0);

const rows = computed(() => items.value.map((report) => ({
  reportId: report.reportId,
  memo: report.memo,
  range: formatReportRange(report.from, report.to),
  createdAt: formatDateTime(report.createdAt),
  badge: reportBadge(report.aiStatus),
})));

const linkFor = (number) => ({
  name: 'admin-report-list',
  query: number > 1 ? { page: String(number) } : {},
});

// 응답을 기다리는 동안 다시 눌러도 요청을 새로 보내지 않고 기다리던 요청을 쓴다
const retry = () => {
  refetch({ cancelRefetch: false });
};

// 다른 쪽으로 옮기면 목록 맨 위부터 보이게 한다
watch(page, () => {
  window.scrollTo({ top: 0 });
});
</script>

<template>
  <PageNotFound v-if="forbidden" />
  <div
    v-else
    class="mx-auto flex w-full max-w-[880px] flex-col gap-7"
  >
    <div class="flex flex-col gap-1.5">
      <h1 class="text-[32px] leading-[1.25] font-bold tracking-[-0.02em]">
        운영 리포트
      </h1>
      <p class="text-text-sub">
        오픈이나 부하 테스트가 끝난 구간을 골라 병목과 다음 할 일을 확인해요.
      </p>
    </div>

    <AdminReportCreateForm @forbidden="createForbidden = true" />

    <section class="flex flex-col gap-3.5">
      <h2 :class="SECTION_TITLE_CLASS">
        만든 리포트
      </h2>
      <NoticeBand
        v-if="offlineNotice"
        :tone="offlineNotice.tone"
        :title="offlineNotice.title"
      />
      <template v-if="data">
        <template v-if="rows.length > 0">
          <div
            class="overflow-x-auto rounded-card border border-border bg-surface"
            :aria-busy="isPlaceholderData || undefined"
          >
            <table
              aria-label="만든 리포트"
              class="w-full min-w-[640px] border-collapse nums"
            >
              <thead>
                <tr>
                  <th
                    v-for="column in COLUMNS"
                    :key="column"
                    scope="col"
                    :class="HEAD_CLASS"
                  >
                    {{ column }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in rows"
                  :key="row.reportId"
                >
                  <!-- 메모는 관리자가 쓴 글이다. 글자로만 넣는다 -->
                  <td :class="CELL_CLASS">
                    <RouterLink
                      :to="{ name: 'admin-report-detail', params: { reportId: row.reportId } }"
                      class="font-semibold text-primary-text hover:text-primary-text-hover"
                    >
                      {{ row.memo }}
                    </RouterLink>
                  </td>
                  <td :class="CELL_CLASS">
                    {{ row.range }}
                  </td>
                  <td :class="CELL_CLASS">
                    {{ row.createdAt }}
                  </td>
                  <td :class="CELL_CLASS">
                    <StatusBadge
                      v-if="row.badge"
                      :tone="row.badge.tone"
                      :label="row.badge.label"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <PageNav
            v-if="totalPages > 1"
            :page="page"
            :total-pages="totalPages"
            :link-for="linkFor"
          />
        </template>
        <EmptyState
          v-else
          icon="search"
          title="아직 만든 리포트가 없어요"
          description="위에서 구간을 골라 리포트를 만들어 주세요."
        />
      </template>
      <LoadFailed
        v-else-if="loadFailed"
        title="목록을 불러오지 못했어요"
        :retrying="isFetching"
        @retry="retry"
      />
    </section>
  </div>
</template>
