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
  queue: { track: 'h-6 bg-border', bar: 'bg-primary' },
  countdown: { track: 'h-4 bg-border', bar: 'bg-primary' },
  danger: { track: 'h-4 bg-destructive-border', bar: 'bg-destructive' },
};

const percent = computed(() => Math.round(Math.min(100, Math.max(0, props.value))));
</script>

<template>
  <div
    role="progressbar"
    :aria-label="label"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="percent"
    class="ticks w-full overflow-hidden"
    :class="TONES[tone].track"
  >
    <div
      class="size-full transition-transform duration-500"
      :class="TONES[tone].bar"
      :style="{ transform: `translateX(-${100 - percent}%)` }"
    />
  </div>
</template>
