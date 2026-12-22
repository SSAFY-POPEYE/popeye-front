<script setup>
import { computed } from 'vue';
import StatCard from '@/shared/ui/StatCard.vue';
import { summarizeMetrics } from './adminReportFormat.js';

// FN-15 리포트 상세의 요약 숫자. 아래 표와 같은 값으로 계산하고, 합계인지 최댓값인지 라벨에 적는다.

const props = defineProps({
  /** 임시 계약 ADMIN-03의 metrics.rows */
  rows: {
    type: Array,
    required: true,
  },
});

const items = computed(() => summarizeMetrics(props.rows));
</script>

<template>
  <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
    <StatCard
      v-for="item in items"
      :key="item.key"
      :label="item.label"
      :value="item.value"
      :unit="item.unit"
    />
  </div>
</template>
