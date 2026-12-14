<script setup>
// 대기 현황의 숫자 카드 (docs/05-design.md 3절, 시안 QueueWaiting·QueuePassed).
// 2초마다 바뀌는 숫자라 aria-live를 붙이지 않는다 (05-design 6절).
defineProps({
  label: {
    type: String,
    required: true,
  },
  /** 보여줄 숫자 (이미 표시용으로 바꾼 글자) */
  value: {
    type: String,
    required: true,
  },
  /** 숫자 뒤의 단위. 예: "번" */
  unit: {
    type: String,
    default: '',
  },
  /** 지나간 번호처럼 더는 쓰지 않는 값. 흐린 색과 취소선 */
  struck: {
    type: Boolean,
    default: false,
  },
});
</script>

<template>
  <div class="flex flex-col gap-1 rounded-card border border-border bg-surface px-6 py-5 text-left">
    <span class="text-sm text-text-muted">{{ label }}</span>
    <span class="text-[28px] leading-[1.2] font-bold tracking-[-0.02em] nums">
      <span :class="{ 'text-text-muted line-through': struck }">{{ value }}</span>
      <span
        v-if="unit"
        class="ml-0.5 text-base font-semibold"
      >{{ unit }}</span>
    </span>
  </div>
</template>
