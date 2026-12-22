<script setup>
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/shadcn/card/index.js';

// 대기 현황과 리포트 요약의 숫자 카드 (docs/05-design.md 3절, 시안 QueueWaiting·QueuePassed).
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
  <Card
    size="sm"
    class="text-left"
  >
    <CardHeader>
      <CardDescription>{{ label }}</CardDescription>
      <CardTitle
        class="leading-tight font-bold tracking-tight nums group-data-[size=sm]/card:text-[28px]"
      >
        <span :class="{ 'text-muted-foreground line-through': struck }">{{ value }}</span>
        <span
          v-if="unit"
          class="ml-0.5 text-base font-semibold"
        >{{ unit }}</span>
      </CardTitle>
    </CardHeader>
  </Card>
</template>
