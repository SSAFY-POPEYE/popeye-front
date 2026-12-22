<script setup>
import { computed } from 'vue';
import { CurveType, Scale } from '@unovis/ts';
import {
  VisAxis,
  VisLine,
  VisScatter,
  VisXYContainer,
} from '@unovis/vue';
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/shared/shadcn/card/index.js';
import {
  ChartContainer,
  ChartCrosshair,
  ChartTooltip,
  ChartTooltipContent,
  componentToString,
} from '@/shared/shadcn/chart/index.js';
import { formatTime, formatTimeRange } from '@/shared/time/kst.js';
import { formatMetric, metricSeries } from './adminReportFormat.js';

// FN-15 리포트 상세의 차트 하나 (shadcn Chart, 그리는 일은 Unovis).
// 값이 없는 구간은 0으로 그리지 않고 선을 끊는다. 정확한 값은 숫자 표에 모두 있다.
// 가리키면 나오는 상자는 라이브러리가 HTML 문자열로 만든다. AI가 쓴 글이나 메모를 넣지 않는다.
const props = defineProps({
  /** adminReportFormat.js METRIC_CHARTS의 하나 */
  definition: {
    type: Object,
    required: true,
  },
  /** 임시 계약 ADMIN-03의 metrics.rows */
  rows: {
    type: Array,
    required: true,
  },
});

/** 선의 색(styles.css의 변수)과 모양. 색만으로 구분하지 않게 선의 모양도 다르게 한다 */
const LOOKS = Object.freeze({
  context: { color: 'var(--chart-2)', dash: [6, 4] },
  main: { color: 'var(--chart-1)', dash: [] },
  rejected: { color: 'var(--chart-3)', dash: [2, 3] },
  error: { color: 'var(--chart-3)', dash: [] },
});

const X_TICKS = 6;
const Y_TICKS = 4;
const POINT_SIZE = 8;

const series = props.definition.series.map((item) => ({ ...item, ...LOOKS[item.look] }));
const unit = props.definition.unit ?? '';
const config = Object.fromEntries(series.map(({ key, label, color }) => [key, { label, color }]));

const hasNumber = (value) => typeof value === 'number';

/** 구간 하나가 점 하나. data는 가리키면 나오는 상자에 넣을 글이다 */
const points = computed(() => {
  const numbers = series.map(({ key }) => metricSeries(props.rows, key));
  return props.rows.map((row, index) => ({
    index,
    ...Object.fromEntries(series.map(({ key }, order) => [key, numbers[order][index]])),
    data: {
      range: formatTimeRange(row.from, row.to),
      ...Object.fromEntries(series.map(({ key }, order) => {
        const value = numbers[order][index];
        return [key, `${formatMetric(value)}${hasNumber(value) ? unit : ''}`];
      })),
    },
  }));
});

const empty = computed(() => points.value.every((point) => (
  series.every(({ key }) => !hasNumber(point[key]))
)));

const yDomain = computed(() => {
  const numbers = points.value.flatMap((point) => series.map(({ key }) => point[key]))
    .filter(hasNumber);
  return [0, Math.max(1, ...numbers)];
});

// 앞뒤 구간에 값이 없으면 선이 그려지지 않으므로 그 구간만 점으로 보여준다
const isIsolated = (key, index) => [index - 1, index + 1]
  .every((near) => !hasNumber(points.value[near]?.[key]));

const xTicks = computed(() => {
  const step = Math.max(1, Math.ceil(props.rows.length / X_TICKS));
  return points.value.map(({ index }) => index).filter((index) => index % step === 0);
});

const xOf = (point) => point.index;
// Unovis는 undefined에서 선을 끊는다. null은 끊지 않을 수 있어 바꿔 준다
const yOf = (key) => (point) => point[key] ?? undefined;
const isolatedYOf = (key) => (point) => (
  hasNumber(point[key]) && isIsolated(key, point.index) ? point[key] : undefined
);
const formatX = (index) => (props.rows[index] ? formatTime(props.rows[index].from) : '');
const formatY = (value) => (Number.isInteger(value) ? formatMetric(value) : '');
// 정하지 않으면 점(VisScatter)의 값까지 세어 색의 순서가 어긋난다
const yAccessors = series.map(({ key }) => yOf(key));
const crosshairColor = (point, order) => series[order]?.color;

const yScale = Scale.scaleLinear();
const tooltip = componentToString(config, ChartTooltipContent, {
  indicator: 'line',
  labelKey: 'range',
});

// 선이 하나면 제목이 곧 이름이라 범례를 두지 않는다
const legend = series.length > 1 ? series : [];
</script>

<template>
  <Card class="min-w-0 gap-4">
    <CardHeader>
      <CardTitle class="font-semibold">
        <h3>{{ definition.title }}</h3>
      </CardTitle>
      <CardAction v-if="legend.length > 0">
        <ul class="flex flex-wrap justify-end gap-x-4 gap-y-1">
          <li
            v-for="item in legend"
            :key="item.key"
            class="flex items-center gap-1.5 text-[13px] text-muted-foreground"
          >
            <svg
              width="24"
              height="4"
              aria-hidden="true"
              :style="{ color: item.color }"
            >
              <line
                x1="0"
                y1="2"
                x2="24"
                y2="2"
                stroke="currentColor"
                stroke-width="2"
                :stroke-dasharray="item.dash.join(' ') || 'none'"
              />
            </svg>
            <span>{{ item.label }}</span>
          </li>
        </ul>
      </CardAction>
    </CardHeader>
    <CardContent>
      <ChartContainer
        role="img"
        :aria-label="`${definition.title} 차트. 숫자는 숫자 표에서 볼 수 있어요.`"
        :config="config"
        class="relative aspect-auto h-[220px] nums"
        cursor
      >
        <VisXYContainer
          :data="points"
          :y-domain="yDomain"
          :y-scale="yScale"
          :margin="{ top: 8, right: 12 }"
          :duration="0"
        >
          <template
            v-for="item in series"
            :key="item.key"
          >
            <VisLine
              :x="xOf"
              :y="yOf(item.key)"
              :color="item.color"
              :line-dash-array="item.dash"
              :curve-type="CurveType.Linear"
              :duration="0"
            />
            <VisScatter
              :x="xOf"
              :y="isolatedYOf(item.key)"
              :color="item.color"
              :size="POINT_SIZE"
              :duration="0"
            />
          </template>
          <VisAxis
            type="x"
            :x="xOf"
            :tick-values="xTicks"
            :tick-format="formatX"
            :grid-line="false"
            :tick-line="false"
            :duration="0"
          />
          <VisAxis
            type="y"
            :num-ticks="Y_TICKS"
            :tick-format="formatY"
            :tick-line="false"
            :domain-line="false"
            :duration="0"
          />
          <ChartTooltip />
          <ChartCrosshair
            :x="xOf"
            :y="yAccessors"
            :template="tooltip"
            :color="crosshairColor"
            :duration="0"
          />
        </VisXYContainer>
        <!-- 모든 구간에 값이 없으면 빈 축 대신 표와 같은 –를 보여준다 -->
        <div
          v-if="empty"
          class="absolute inset-0 flex items-center justify-center bg-card text-muted-foreground"
        >
          –
        </div>
      </ChartContainer>
    </CardContent>
  </Card>
</template>
