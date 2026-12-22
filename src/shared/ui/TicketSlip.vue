<script setup>
// 세로 티켓 한 장 (번호표 디자인). 안에 TicketPart를 이어 넣으면 칸 사이에 점선과 양옆 홈이 생긴다.
</script>

<template>
  <div class="ticket-outline">
    <div class="flex flex-col">
      <slot />
    </div>
  </div>
</template>
