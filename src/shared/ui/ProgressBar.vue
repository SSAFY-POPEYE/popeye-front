<script setup>
import { computed } from 'vue';

// 진행 막대 (docs/05-design.md 3절). 꾸밈이다. 판단에 쓰지 않는다.
// 모양: queue는 대기 화면(시안 QueueWaiting), countdown은 남은 예약 시간(시안 Reserve),
// danger는 1분 이하와 만료(시안 ReserveLastMinute, ReserveExpired).
const props = defineProps({
  /** 0~100 */
  value: {
    type: Number,
    required: true,
  },
  label: {
    type: String,
    required: true,
  },
  tone: {
    type: String,
    default: 'queue',
    validator: (value) => ['queue', 'countdown', 'danger'].includes(value),
  },
});

const TONES = {
  queue: { track: 'h-2 bg-track', bar: 'bg-primary' },
  countdown: { track: 'h-1.5 bg-border', bar: 'bg-text' },
  danger: { track: 'h-1.5 bg-danger-soft-border', bar: 'bg-danger-border' },
};

const percent = computed(() => Math.round(Math.min(100, Math.max(0, props.value))));
const tone = computed(() => TONES[props.tone]);
</script>

<template>
  <div
    role="progressbar"
    :aria-label="label"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="percent"
    class="w-full overflow-hidden rounded-bar"
    :class="tone.track"
  >
    <div
      class="h-full rounded-bar transition-[width] duration-500"
      :class="tone.bar"
      :style="{ width: `${percent}%` }"
    />
  </div>
</template>
