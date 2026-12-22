<script setup>
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';
import {
  CategoryScale,
  Chart,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { formatTime, formatTimeRange } from '@/shared/time/kst.js';
import { METRIC_CHARTS, formatMetric, metricSeries } from './adminReportFormat.js';

// FN-15 리포트 상세의 차트. 아래 표와 같은 값을 시각 순서로 그린다.
// 값이 없는 구간은 0으로 그리지 않고 선을 끊는다. 정확한 값은 표에 모두 있다.
// chart.js는 쓰는 부품만 등록한다. 이 화면의 파일에만 들어간다.

const props = defineProps({
  /** 임시 계약 ADMIN-03의 metrics.rows */
  rows: {
    type: Array,
    required: true,
  },
});

Chart.register(
  CategoryScale,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
);

/** 선의 색(styles.css의 토큰)과 모양. 색만으로 구분하지 않게 선과 점의 모양도 다르게 한다 */
const LOOKS = Object.freeze({
  context: { color: '--color-text-muted', dash: [6, 4], pointStyle: 'crossRot' },
  main: { color: '--color-primary', dash: [], pointStyle: 'circle' },
  rejected: { color: '--color-danger-border', dash: [2, 3], pointStyle: 'triangle' },
  error: { color: '--color-danger-border', dash: [], pointStyle: 'triangle' },
});

const POINT_RADIUS = 4;

const canvasList = ref([]);
// 화면 상태가 아니라서 ref에 넣지 않는다
let charts = [];

const isEmpty = (series) => series.every(
  ({ key }) => metricSeries(props.rows, key).every((value) => value === null),
);

const cards = computed(() => METRIC_CHARTS.map(({ key, title, series }) => ({
  key,
  title,
  empty: isEmpty(series),
  ariaLabel: `${title} 차트. 숫자는 아래 표에서 볼 수 있어요.`,
  // 선이 하나면 제목이 곧 이름이라 범례를 두지 않는다
  legend: series.length < 2 ? [] : series.map((item) => ({
    key: item.key,
    label: item.label,
    color: `var(${LOOKS[item.look].color})`,
    dash: LOOKS[item.look].dash.join(' ') || 'none',
  })),
})));

const readToken = (name) => getComputedStyle(document.documentElement)
  .getPropertyValue(name)
  .trim();

// 앞뒤 구간에 값이 없으면 선이 그려지지 않으므로 점으로 보여준다
const isolatedRadius = ({ dataset, dataIndex }) => {
  const hasNeighbor = [dataIndex - 1, dataIndex + 1]
    .some((index) => typeof dataset.data[index] === 'number');
  return hasNeighbor ? 0 : POINT_RADIUS;
};

const datasetOf = ({ key, label, look }) => {
  const { dash, pointStyle } = LOOKS[look];
  const color = readToken(LOOKS[look].color);
  // crossRot은 테두리로만 그려진다. 나머지는 바탕색 테두리로 겹친 선과 떼어 놓는다
  const pointBorderColor = pointStyle === 'crossRot' ? color : readToken('--color-surface');
  return {
    label,
    data: metricSeries(props.rows, key),
    borderColor: color,
    borderWidth: 2,
    borderDash: dash,
    borderJoinStyle: 'round',
    pointStyle,
    pointRadius: isolatedRadius,
    pointBackgroundColor: color,
    pointBorderColor,
    pointBorderWidth: 2,
    pointHoverRadius: POINT_RADIUS,
    pointHoverBackgroundColor: color,
    pointHoverBorderColor: pointBorderColor,
    pointHoverBorderWidth: 2,
  };
};

const dataOf = ({ series }) => ({
  labels: props.rows.map((row) => formatTime(row.from)),
  datasets: series.map(datasetOf),
});

const tooltipTitle = ([item]) => {
  const row = item && props.rows[item.dataIndex];
  return row ? formatTimeRange(row.from, row.to) : '';
};

const optionsOf = ({ unit = '' }) => ({
  maintainAspectRatio: false,
  // 움직임을 쓰지 않는다. prefers-reduced-motion을 따로 확인하지 않아도 된다
  animation: false,
  // 바닥(0)에 있는 점이 반으로 잘리지 않게 한다
  clip: false,
  interaction: { mode: 'index', intersect: false },
  scales: {
    x: {
      offset: true,
      grid: { display: false },
      border: { color: readToken('--color-border-strong') },
      ticks: { color: readToken('--color-text-muted'), maxRotation: 0, autoSkipPadding: 12 },
    },
    y: {
      beginAtZero: true,
      grid: { color: readToken('--color-border'), drawTicks: false },
      border: { display: false },
      ticks: {
        color: readToken('--color-text-muted'),
        padding: 8,
        precision: 0,
        maxTicksLimit: 5,
        callback: (value) => formatMetric(value),
      },
    },
  },
  plugins: {
    tooltip: {
      backgroundColor: readToken('--color-surface'),
      borderColor: readToken('--color-border-strong'),
      borderWidth: 1,
      titleColor: readToken('--color-text-muted'),
      bodyColor: readToken('--color-text'),
      multiKeyBackground: readToken('--color-surface'),
      padding: 12,
      caretSize: 0,
      boxWidth: 12,
      boxHeight: 2,
      boxPadding: 6,
      callbacks: {
        title: tooltipTitle,
        label: ({ dataset, parsed }) => `${dataset.label} ${formatMetric(parsed.y)}${unit}`,
        labelColor: ({ dataset }) => ({
          borderColor: dataset.borderColor,
          backgroundColor: dataset.borderColor,
        }),
      },
    },
  },
});

/** 가리킨 시각을 세로선으로 보여준다 */
const hoverLine = {
  id: 'hoverLine',
  beforeDatasetsDraw: (chart) => {
    const [active] = chart.getActiveElements();
    if (!active) return;
    const { ctx, chartArea } = chart;
    ctx.save();
    ctx.strokeStyle = readToken('--color-border-strong');
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(active.element.x, chartArea.top);
    ctx.lineTo(active.element.x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};

onMounted(() => {
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  charts = canvasList.value.map((canvas) => {
    const definition = METRIC_CHARTS.find(({ key }) => key === canvas.dataset.chart);
    const chart = new Chart(canvas, {
      type: 'line',
      data: dataOf(definition),
      options: optionsOf(definition),
      plugins: [hoverLine],
    });
    return { definition, chart };
  });
});

// AI 해석을 기다리며 다시 조회해도 숫자가 같으면 vue-query가 같은 rows를 주므로 다시 그리지 않는다.
// 숫자가 바뀌면 차트를 새로 만들지 않고 값만 바꾼다.
watch(() => props.rows, () => {
  charts.forEach(({ definition, chart }) => {
    chart.data = dataOf(definition);
    chart.update();
  });
});

onBeforeUnmount(() => {
  charts.forEach(({ chart }) => chart.destroy());
  charts = [];
});
</script>

<template>
  <div class="grid grid-cols-1 gap-3 lg:grid-cols-2">
    <div
      v-for="card in cards"
      :key="card.key"
      class="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-5"
    >
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 class="text-base font-bold">
          {{ card.title }}
        </h3>
        <ul
          v-if="card.legend.length > 0"
          class="flex flex-wrap gap-x-4 gap-y-1"
        >
          <li
            v-for="item in card.legend"
            :key="item.key"
            class="flex items-center gap-1.5 text-[13px] text-text-sub"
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
                :stroke-dasharray="item.dash"
              />
            </svg>
            <span>{{ item.label }}</span>
          </li>
        </ul>
      </div>
      <!-- chart.js가 부모의 크기에 맞춘다. 높이를 여기서 정하고 폭은 화면을 따른다 -->
      <div class="relative h-[220px]">
        <canvas
          ref="canvasList"
          role="img"
          :data-chart="card.key"
          :aria-label="card.ariaLabel"
        />
        <!-- 모든 구간에 값이 없으면 빈 축 대신 표와 같은 –를 보여준다 -->
        <div
          v-if="card.empty"
          class="absolute inset-0 flex items-center justify-center bg-surface text-text-muted"
        >
          –
        </div>
      </div>
    </div>
  </div>
</template>
