<script setup>
import AppIcon from './AppIcon.vue';
import BaseButton from './BaseButton.vue';

// 화면을 그릴 수 없는 오류가 났을 때 (FN-11). 시안: Crash
// "새로고침해 주세요"라고 쓰지 않는다. 버튼이 다시 불러온다.
const emit = defineEmits(['reload']);
</script>

<template>
  <section
    role="alert"
    class="mx-auto flex max-w-[720px] flex-col items-center gap-3 rounded-card border border-border
      bg-surface px-6 py-18 text-center"
  >
    <span class="flex size-14 items-center justify-center rounded-full bg-track text-text-sub">
      <AppIcon
        name="refresh"
        :size="26"
      />
    </span>
    <h2 class="text-[22px] leading-[1.35] font-bold tracking-[-0.01em]">
      화면을 다시 불러올게요
    </h2>
    <p class="max-w-[420px] text-[15px] text-text-sub">
      번호와 예약은 그대로예요.
    </p>
    <div class="mt-2">
      <BaseButton
        icon="refresh"
        @click="emit('reload')"
      >
        다시 불러오기
      </BaseButton>
    </div>
  </section>
</template>
