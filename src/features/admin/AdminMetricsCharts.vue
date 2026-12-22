<script setup>
import AdminMetricChart from './AdminMetricChart.vue';
import { METRIC_CHARTS } from './adminReportFormat.js';

// FN-15 리포트 상세의 차트 4개. 숫자 표와 같은 값을 시각 순서로 그린다.
defineProps({
  /** 임시 계약 ADMIN-03의 metrics.rows */
  rows: {
    type: Array,
    required: true,
  },
});
</script>

<template>
  <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
    <AdminMetricChart
      v-for="definition in METRIC_CHARTS"
      :key="definition.key"
      :definition="definition"
      :rows="rows"
    />
  </div>
</template>
