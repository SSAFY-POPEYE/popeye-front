<script setup>
import { AlertDialogCancel } from '@/shared/shadcn/alert-dialog/index.js';
import { Button } from '@/shared/shadcn/button/index.js';
import ConfirmDialog from '@/shared/ui/ConfirmDialog.vue';

// 팝업 등록 화면을 작성 중에 나가려 할 때의 확인 창 (test-feedback T-12, 06-open-questions F-82).
// 틀은 예약 시간 만료 창(ReserveExpiredDialog)과 같다. 문구는 명세에 없어 새로 썼다.
// 처음 초점, Esc, 덮개 바깥은 모두 "계속 작성하기"다. 초점을 돌려주는 일은 부모가 한다.
const emit = defineEmits(['stay', 'leave']);
</script>

<template>
  <ConfirmDialog
    title="작성 중인 내용이 사라져요"
    description="이 화면을 나가면 입력한 내용은 남지 않아요."
    dismissible
    @dismiss="emit('stay')"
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
      계속 작성하기
    </AlertDialogCancel>
  </ConfirmDialog>
</template>
