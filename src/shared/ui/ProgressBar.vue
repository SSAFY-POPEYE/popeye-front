<script setup>
import { computed } from 'vue';
import { Progress } from '@/shared/shadcn/progress/index.js';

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
  queue: 'h-2',
  countdown: 'bg-border *:data-[slot=progress-indicator]:bg-foreground',
  danger: 'bg-destructive-border *:data-[slot=progress-indicator]:bg-destructive',
};

const percent = computed(() => Math.round(Math.min(100, Math.max(0, props.value))));
</script>

<template>
  <Progress
    :model-value="percent"
    :aria-label="label"
    class="*:data-[slot=progress-indicator]:duration-500"
    :class="TONES[tone]"
  />
</template>
