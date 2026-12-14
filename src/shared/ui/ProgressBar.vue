<script setup>
import { computed } from 'vue';

// 진행 막대 (docs/05-design.md 3절, 시안 QueueWaiting). 꾸밈이다. 판단에 쓰지 않는다.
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
});

const percent = computed(() => Math.round(Math.min(100, Math.max(0, props.value))));
</script>

<template>
  <div
    role="progressbar"
    :aria-label="label"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="percent"
    class="h-2 w-full overflow-hidden rounded-bar bg-track"
  >
    <div
      class="h-full rounded-bar bg-primary transition-[width] duration-500"
      :style="{ width: `${percent}%` }"
    />
  </div>
</template>
