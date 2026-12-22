<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/shared/shadcn/card/index.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/shadcn/tabs/index.js';
import { formatDateTime } from '@/shared/time/kst.js';
import BaseButton from '@/shared/ui/BaseButton.vue';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import EmptyState from '@/shared/ui/EmptyState.vue';
import LoadFailed from '@/shared/ui/LoadFailed.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import PageBreadcrumb from '@/shared/ui/PageBreadcrumb.vue';
import PageNotFound from '@/shared/ui/PageNotFound.vue';
import PageSkeleton from '@/shared/ui/PageSkeleton.vue';
import { usePausedNotice } from '@/shared/ui/failureNotice.js';
import { useLoadFailed } from '@/shared/ui/loadFailed.js';
import AdminAiAnalysis from './AdminAiAnalysis.vue';
import AdminMetricsCharts from './AdminMetricsCharts.vue';
import AdminMetricsSummary from './AdminMetricsSummary.vue';
import AdminMetricsTable from './AdminMetricsTable.vue';
import { FORBIDDEN_CODE } from './adminReportApi.js';
import { formatReportRange, isValidAnalysis } from './adminReportFormat.js';
import { useReport } from './adminReportQueries.js';
import { useRequestAiAnalysis } from './useRequestAiAnalysis.js';

// FN-15 관리자 리포트 상세 (docs/02-screens.md). 시안이 없어 팝업 관리 상세(HostDetail)의 모양을 따른다.
// 위쪽은 서버가 집계한 숫자(요약 카드, 차트, 표), 아래쪽은 "AI 해석"이라고 표시한 AI의 글이다.
// AI 해석이 끝나지 않았으면 끝날 때까지 다시 조회한다. 다시 열 때는 AI를 부르지 않는다.
// 다시 조회가 실패해도 보던 표와 해석은 지우지 않는다 (vue-query가 받은 값을 남긴다).

const SECTION_TITLE_CLASS = 'text-lg font-semibold';

/** AI 해석이 끝나지 않았을 때 (명세 문구 + 새로 쓴 설명) */
const ANALYZING_NOTICE = Object.freeze({
  tone: 'info',
  title: '분석하고 있어요',
  description: '화면을 닫아도 분석은 이어져요. 끝나면 여기에 보여 드려요.',
});

/** AI가 답하지 않았거나 형식이 틀렸을 때 (명세 문구) */
const AI_FAILED_NOTICE = Object.freeze({
  tone: 'warning',
  title: 'AI 해석을 받지 못했어요',
  description: '위의 숫자 표는 서버가 집계한 값이라 그대로 볼 수 있어요.',
});

/** AI가 근거로 든 숫자가 표에 없을 때 (명세 문구) */
const MISMATCH_NOTICE = Object.freeze({
  tone: 'warning',
  title: '표와 다른 숫자가 있어요',
  description: '표를 기준으로 읽어 주세요.',
});

/** 해석 칸이 보여줄 것 */
const AI_VIEW = Object.freeze({
  ANALYZING: 'analyzing',
  FAILED: 'failed',
  DONE: 'done',
});

const route = useRoute();
const reportId = computed(() => String(route.params.reportId));

const reportQuery = useReport(reportId);
const {
  data: report,
  error,
  isFetching,
  refetch,
} = reportQuery;
const loadFailed = useLoadFailed(reportQuery);
// 연결이 끊겨 받은 상세 없이 멈춰 있으면 오프라인 안내 (FN-11, F-57)
const offlineNotice = usePausedNotice(reportQuery);

const aiRequest = useRequestAiAnalysis(reportId);
const {
  busy: aiBusy,
  failureMessage: aiFailureMessage,
  notice: aiNotice,
  request: requestAi,
} = aiRequest;

// 서버가 관리자가 아니라고 하면 관리자 화면이 있다는 것도 알리지 않는다 (FN-14)
const forbidden = computed(() => error.value?.code === FORBIDDEN_CODE
  || aiRequest.forbidden.value);
const notFound = computed(() => error.value?.code === 'REPORT_NOT_FOUND');

const subtitle = computed(() => {
  if (!report.value) return '';
  const { from, to, createdAt } = report.value;
  return `${formatReportRange(from, to)} · 만든 시각 ${formatDateTime(createdAt)}`;
});

const metricRows = computed(() => {
  const rows = report.value?.metrics?.rows;
  return Array.isArray(rows) ? rows : [];
});

// 모르는 aiStatus와 형식이 틀린 답은 받지 못한 것으로 보고 다시 받게 한다 (04 12절)
const aiView = computed(() => {
  if (!report.value) return null;
  if (report.value.aiStatus === 'ANALYZING') return AI_VIEW.ANALYZING;
  if (report.value.aiStatus === 'COMPLETED' && isValidAnalysis(report.value.ai)) {
    return AI_VIEW.DONE;
  }
  return AI_VIEW.FAILED;
});

// 다시 받기를 누를 수 있는 때: 받지 못했거나, 표와 다른 숫자가 있을 때
const canRequestAi = computed(() => aiView.value === AI_VIEW.FAILED
  || (aiView.value === AI_VIEW.DONE && report.value.evidenceMismatch === true));

// 응답을 기다리는 동안 다시 눌러도 요청을 새로 보내지 않고 기다리던 요청을 쓴다
const retry = () => {
  refetch({ cancelRefetch: false });
};
</script>

<template>
  <PageNotFound v-if="forbidden" />
  <div
    v-else
    class="flex flex-col gap-7"
  >
    <PageBreadcrumb
      :parent="{ label: '운영 리포트', to: { name: 'admin-report-list' } }"
      :current="report?.memo"
    />

    <EmptyState
      v-if="notFound"
      icon="search"
      title="찾을 수 없는 리포트예요"
    >
      <ButtonLink :to="{ name: 'admin-report-list' }">
        운영 리포트 목록으로
      </ButtonLink>
    </EmptyState>

    <template v-else-if="report">
      <div class="flex flex-col gap-1.5">
        <!-- 메모는 관리자가 쓴 글이다. 글자로만 넣는다 -->
        <h1 class="text-3xl leading-tight font-bold tracking-tight">
          {{ report.memo }}
        </h1>
        <p class="text-muted-foreground nums">
          {{ subtitle }}
        </p>
      </div>

      <section class="flex flex-col gap-3.5">
        <h2 :class="SECTION_TITLE_CLASS">
          집계한 숫자
        </h2>
        <template v-if="metricRows.length > 0">
          <AdminMetricsSummary :rows="metricRows" />
          <Tabs default-value="charts">
            <TabsList
              aria-label="보는 방법"
              class="h-11!"
            >
              <TabsTrigger
                value="charts"
                class="px-4"
              >
                차트
              </TabsTrigger>
              <TabsTrigger
                value="table"
                class="px-4"
              >
                숫자 표
              </TabsTrigger>
            </TabsList>
            <TabsContent value="charts">
              <AdminMetricsCharts :rows="metricRows" />
            </TabsContent>
            <TabsContent value="table">
              <AdminMetricsTable :rows="metricRows" />
            </TabsContent>
          </Tabs>
        </template>
        <p class="text-sm text-muted-foreground">
          서버가 집계한 값이에요. 값이 없는 칸은 –로 표시해요.
        </p>
      </section>

      <Card aria-live="polite">
        <CardHeader>
          <CardTitle :class="SECTION_TITLE_CLASS">
            <h2>AI 해석</h2>
          </CardTitle>
        </CardHeader>
        <CardContent class="flex flex-col gap-5">
          <NoticeBand
            v-if="aiView === AI_VIEW.ANALYZING"
            :tone="ANALYZING_NOTICE.tone"
            :title="ANALYZING_NOTICE.title"
            :description="ANALYZING_NOTICE.description"
          />
          <NoticeBand
            v-else-if="aiView === AI_VIEW.FAILED"
            :tone="AI_FAILED_NOTICE.tone"
            :title="AI_FAILED_NOTICE.title"
            :description="AI_FAILED_NOTICE.description"
          />
          <NoticeBand
            v-else-if="report.evidenceMismatch === true"
            :tone="MISMATCH_NOTICE.tone"
            :title="MISMATCH_NOTICE.title"
            :description="MISMATCH_NOTICE.description"
          />

          <!-- 보내는 동안과 보낸 뒤의 안내는 누른 버튼 가까이에 둔다 -->
          <NoticeBand
            v-if="aiNotice"
            :tone="aiNotice.tone"
            :title="aiNotice.title"
            :description="aiNotice.description"
          />
          <NoticeBand
            v-else-if="aiFailureMessage"
            tone="error"
            :title="aiFailureMessage"
          />
          <div
            v-if="canRequestAi"
            class="flex"
          >
            <BaseButton
              variant="secondary"
              icon="refresh"
              :busy="aiBusy"
              busy-text="분석하고 있어요"
              @click="requestAi"
            >
              AI 해석 다시 받기
            </BaseButton>
          </div>

          <AdminAiAnalysis
            v-if="aiView === AI_VIEW.DONE"
            :analysis="report.ai"
          />
        </CardContent>
      </Card>
    </template>

    <NoticeBand
      v-else-if="offlineNotice"
      :tone="offlineNotice.tone"
      :title="offlineNotice.title"
    />

    <LoadFailed
      v-else-if="loadFailed"
      title="리포트를 불러오지 못했어요"
      :retrying="isFetching"
      @retry="retry"
    />

    <PageSkeleton
      v-else
      kind="detail"
    />
  </div>
</template>
