<script setup>
import { onMounted, ref } from 'vue';
import AppIcon from '@/shared/ui/AppIcon.vue';
import BaseButton from '@/shared/ui/BaseButton.vue';

// 팝업 등록 화면을 작성 중에 나가려 할 때의 확인 창 (test-feedback T-12, 06-open-questions F-82).
// 틀은 예약 시간 만료 창(ReserveExpiredDialog)과 같다. 문구는 명세에 없어 새로 썼다.
// 처음 초점, Esc, 덮개 바깥은 모두 "계속 작성하기"다. 창 뒤의 화면은 부모가 inert로 막는다.
// @keydown.esc, @click.self를 쓰지 않는다. 다른 화면이 쓰지 않는 Vue 도우미가 처음 받는 JS에 붙는다
// (gzip 0.16 kB, 12-18 측정)
const emit = defineEmits(['stay', 'leave']);

const stayButton = ref(null);

const onBackdropClick = (event) => {
  if (event.target === event.currentTarget) emit('stay');
};

const onKeydown = (event) => {
  if (event.key === 'Escape') emit('stay');
};

onMounted(() => {
  stayButton.value?.$el?.focus();
});
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-text/56 p-6"
    @click="onBackdropClick"
  >
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="host-leave-title"
      aria-describedby="host-leave-description"
      class="flex w-full max-w-[420px] flex-col gap-5 rounded-[20px] bg-surface p-8"
      @keydown="onKeydown"
    >
      <span
        class="flex size-14 items-center justify-center rounded-full bg-warning-soft
          text-warning-text"
      >
        <AppIcon
          name="warning"
          :size="26"
        />
      </span>
      <div class="flex flex-col gap-2">
        <h2
          id="host-leave-title"
          class="text-2xl leading-[1.3] font-bold tracking-[-0.02em]"
        >
          작성 중인 내용이 사라져요
        </h2>
        <p
          id="host-leave-description"
          class="text-text-sub"
        >
          이 화면을 나가면 입력한 내용은 남지 않아요.
        </p>
      </div>
      <div class="flex flex-col gap-2.5">
        <BaseButton
          ref="stayButton"
          block
          @click="emit('stay')"
        >
          계속 작성하기
        </BaseButton>
        <BaseButton
          variant="secondary"
          block
          @click="emit('leave')"
        >
          나가기
        </BaseButton>
      </div>
    </div>
  </div>
</template>
