<script setup>
// 가로로 긴 표 한 장 (번호표 디자인). 왼쪽 조각(stub)에는 날짜나 시간, 오른쪽에는 내용을 넣는다.
// 색만으로 상태를 알리지 않는다. 상태 글자는 내용 쪽에 함께 쓴다 (05-design 6절).
defineProps({
  /** 왼쪽 조각의 색. open: 예약 중, soon: 예약 예정, done: 매진, danger: 시간이 얼마 없음 */
  tone: {
    type: String,
    default: 'open',
    validator: (value) => ['open', 'soon', 'done', 'danger'].includes(value),
  },
  /** 왼쪽 조각을 넓게 (남은 시간, 방문 시간대) */
  wide: {
    type: Boolean,
    default: false,
  },
});

const TONES = {
  open: 'bg-primary text-primary-foreground border-white/70',
  soon: 'bg-soon text-soon-foreground border-primary/50',
  done: 'bg-done text-done-foreground border-ticket-line',
  danger: 'bg-destructive text-white border-white/70',
};
</script>

<template>
  <div class="ticket-outline">
    <div
      class="ticket-notch grid grid-cols-[var(--stub)_minmax(0,1fr)]"
      :class="wide ? '[--stub:128px] sm:[--stub:228px]' : '[--stub:100px] sm:[--stub:176px]'"
    >
      <div
        class="flex min-w-0 flex-col justify-center gap-1.5 rounded-l-[20px] border-r-2
          border-dashed px-4 whitespace-nowrap sm:px-7"
        :class="TONES[tone]"
      >
        <slot name="stub" />
      </div>
      <div class="min-w-0 rounded-r-[20px] bg-card">
        <slot />
      </div>
    </div>
  </div>
</template>
