<script setup>
// 세로 티켓(TicketSlip)의 한 칸. 앞 칸이 있으면 위쪽에 뜯는 점선을 긋는다.
// 칸이 맞닿는 곳의 높이가 소수여도 틈이 보이지 않게 1px 겹친다.
</script>

<template>
  <div
    class="ticket-cut relative bg-card px-6 py-7 first:rounded-t-[20px] last:rounded-b-[20px]
      not-first:-mt-px not-first:before:absolute
      not-first:before:inset-x-5 not-first:before:top-0 not-first:before:border-t-2
      not-first:before:border-dashed not-first:before:border-ticket-line sm:px-8"
  >
    <slot />
  </div>
</template>
