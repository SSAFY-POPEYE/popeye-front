<script setup>
import { computed } from 'vue';
import { Card } from '@/shared/shadcn/card/index.js';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/shadcn/table/index.js';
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
  <Card class="py-0">
    <Table
      aria-label="집계한 숫자"
      class="nums"
    >
      <TableHeader class="bg-muted/50">
        <TableRow>
          <TableHead
            rowspan="2"
            scope="col"
            class="px-4 text-muted-foreground"
          >
            시각
          </TableHead>
          <TableHead
            v-for="group in METRIC_GROUPS"
            :key="group.label"
            :colspan="group.columns.length"
            scope="colgroup"
            class="border-l px-4"
          >
            {{ group.label }}
          </TableHead>
        </TableRow>
        <TableRow>
          <TableHead
            v-for="column in METRIC_COLUMNS"
            :key="column.key"
            scope="col"
            class="px-4 text-right text-muted-foreground"
          >
            {{ headLabel(column) }}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow
          v-for="row in tableRows"
          :key="row.key"
        >
          <TableHead
            scope="row"
            class="px-4"
          >
            {{ row.time }}
          </TableHead>
          <TableCell
            v-for="cell in row.cells"
            :key="cell.key"
            class="px-4 py-3 text-right"
          >
            {{ cell.value }}
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </Card>
</template>
