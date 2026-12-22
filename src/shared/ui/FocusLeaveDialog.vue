<script setup>
import { nextTick } from 'vue';
import { AlertDialogCancel } from '@/shared/shadcn/alert-dialog/index.js';
import { Button } from '@/shared/shadcn/button/index.js';
import ConfirmDialog from './ConfirmDialog.vue';

// 대기·예약 화면에서 로고를 눌러 나가려 할 때의 확인 창 (12-22 배포 점검 #3). 모양은 HostLeaveDialog와 같다.
// 설명과 "계속" 버튼 글은 화면이 정한다 (headerContext.js의 useLeaveQuestion).
// "계속", Esc, 덮개 바깥은 stay로 끝나 초점이 로고로 돌아간다. 화면이 바뀌거나 만료돼 부모가 치울 때는
// 초점을 옮기지 않아, 그다음에 뜨는 창(ReserveExpiredDialog)의 초점을 빼앗지 않는다.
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

const opener = document.activeElement;

const stay = async () => {
  emit('stay');
  await nextTick();
  opener?.focus?.();
};
</script>

<template>
  <ConfirmDialog
    title="메인으로 나갈까요?"
    :description="description"
    dismissible
    @dismiss="stay"
  >
    <Button
      variant="outline"
      class="h-11 px-5"
      @click="emit('leave')"
    >
      나가기
    </Button>
    <AlertDialogCancel
      variant="default"
      class="h-11 px-5"
    >
      {{ stayText }}
    </AlertDialogCancel>
  </ConfirmDialog>
</template>
