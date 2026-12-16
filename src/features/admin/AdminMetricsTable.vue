<script setup>
import { computed } from 'vue';
import { formatTimeRange } from '@/shared/time/kst.js';
import { METRIC_COLUMNS, METRIC_GROUPS, formatMetric } from './adminReportFormat.js';

// FN-15 리포트 상세의 위쪽 숫자 표 (docs/02-screens.md). 서버가 집계한 값으로 그린다.
// AI의 답이 아니라서 AI가 틀려도 표는 맞다. 칸이 많아 가로로 스크롤한다.

const props = defineProps({
  /** 임시 계약 ADMIN-03의 metrics.rows */
  rows: {
    type: Array,
    required: true,
  },
});

const GROUP_HEAD_CLASS = 'border-b border-l border-border bg-surface-sub px-4 py-2.5 text-left'
  + ' text-[13px] font-semibold whitespace-nowrap text-text';
const HEAD_CLASS = 'border-b border-border bg-surface-sub px-4 py-3 text-right text-[13px]'
  + ' font-semibold whitespace-nowrap text-text-muted';
const TIME_HEAD_CLASS = 'border-b border-border bg-surface-sub px-4 py-3 text-left text-[13px]'
  + ' font-semibold whitespace-nowrap text-text-muted';
const CELL_CLASS = 'border-b border-border px-4 py-3 text-right text-[15px] whitespace-nowrap';
const TIME_CELL_CLASS = 'border-b border-border px-4 py-3 text-left text-[15px] font-medium'
  + ' whitespace-nowrap';

const tableRows = computed(() => props.rows.map((row, index) => ({
  key: `${row.from}-${index}`,
  time: formatTimeRange(row.from, row.to),
  cells: METRIC_COLUMNS.map((column) => ({
    key: column.key,
    value: formatMetric(row.values?.[column.key]),
  })),
})));

const headLabel = (column) => (column.unit ? `${column.label} (${column.unit})` : column.label);
</script>

<template>
  <div class="overflow-x-auto rounded-card border border-border bg-surface">
    <table
      aria-label="집계한 숫자"
      class="w-full border-collapse nums"
    >
      <thead>
        <tr>
          <th
            rowspan="2"
            scope="col"
            :class="TIME_HEAD_CLASS"
          >
            시각
          </th>
          <th
            v-for="group in METRIC_GROUPS"
            :key="group.label"
            :colspan="group.columns.length"
            scope="colgroup"
            :class="GROUP_HEAD_CLASS"
          >
            {{ group.label }}
          </th>
        </tr>
        <tr>
          <th
            v-for="column in METRIC_COLUMNS"
            :key="column.key"
            scope="col"
            :class="HEAD_CLASS"
          >
            {{ headLabel(column) }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in tableRows"
          :key="row.key"
        >
          <th
            scope="row"
            :class="TIME_CELL_CLASS"
          >
            {{ row.time }}
          </th>
          <td
            v-for="cell in row.cells"
            :key="cell.key"
            :class="CELL_CLASS"
          >
            {{ cell.value }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
