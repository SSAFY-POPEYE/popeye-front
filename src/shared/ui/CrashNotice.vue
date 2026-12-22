<script setup>
import BaseButton from './BaseButton.vue';
import EmptyState from './EmptyState.vue';

// 화면을 그릴 수 없는 오류가 났을 때 (FN-11). 시안: Crash
// "새로고침해 주세요"라고 쓰지 않는다. 버튼이 다시 불러온다.
const emit = defineEmits(['reload']);
</script>

<template>
  <EmptyState
    role="alert"
    class="mx-auto max-w-[720px]"
    icon="refresh"
    title="화면을 다시 불러올게요"
    description="번호와 예약은 그대로예요."
  >
    <BaseButton
      icon="refresh"
      @click="emit('reload')"
    >
      다시 불러오기
    </BaseButton>
  </EmptyState>
</template>
