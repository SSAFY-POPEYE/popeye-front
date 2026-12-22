<script setup>
import { onMounted, ref } from 'vue';
import AppIcon from './AppIcon.vue';
import BaseButton from './BaseButton.vue';

// 대기·예약 화면에서 로고를 눌러 나가려 할 때의 확인 창 (12-22 배포 점검 #3). 모양은 HostLeaveDialog와 같다.
// 설명과 "계속" 버튼 글은 화면이 정한다 (headerContext.js의 useLeaveQuestion).
// 머리말에 있어 화면을 inert로 막을 수 없으므로 <dialog>의 showModal()로 띄운다. 뒤 화면 막기, Esc,
// 첫 버튼("계속")에 초점 두기를 브라우저가 한다.
// "계속", Esc, 덮개 바깥은 close()로 끝나 초점이 로고로 돌아간다. 화면이 바뀌거나 만료돼 부모가 치울 때는
// close() 없이 사라져, 그다음에 뜨는 창(ReserveExpiredDialog)의 초점을 빼앗지 않는다.
defineProps({
  description: {
    type: String,
    required: true,
  },
  stayText: {
    type: String,
    required: true,
  },
});

const emit = defineEmits(['stay', 'leave']);

const dialog = ref(null);

const close = () => {
  dialog.value.close();
};

const onBackdropClick = (event) => {
  if (event.target === event.currentTarget) close();
};

onMounted(() => {
  dialog.value.showModal();
});
</script>

<template>
  <dialog
    ref="dialog"
    role="alertdialog"
    aria-labelledby="focus-leave-title"
    aria-describedby="focus-leave-description"
    class="size-full max-h-none max-w-none items-center justify-center bg-text/56 p-6 text-text
      backdrop:bg-transparent open:flex"
    @click="onBackdropClick"
    @close="emit('stay')"
  >
    <div class="flex w-full max-w-[420px] flex-col gap-5 rounded-[20px] bg-surface p-8">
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
          id="focus-leave-title"
          class="text-2xl leading-[1.3] font-bold tracking-[-0.02em]"
        >
          메인으로 나갈까요?
        </h2>
        <p
          id="focus-leave-description"
          class="text-text-sub"
        >
          {{ description }}
        </p>
      </div>
      <div class="flex flex-col gap-2.5">
        <BaseButton
          block
          @click="close"
        >
          {{ stayText }}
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
  </dialog>
</template>
