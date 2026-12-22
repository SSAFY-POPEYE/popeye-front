<script setup>
import { buttonVariants } from '@/shared/shadcn/button/index.js';
import ConfirmDialog from '@/shared/ui/ConfirmDialog.vue';

// 예약 시간 만료 창 (FN-09, 시안 ReserveExpired). "확인"을 누르면 팝업 상세로 간다.
// 상세는 만료 안내와 "다시 줄 서기"를 보여준다 (06-open-questions F-35). 뒤로 가기로 예약 화면에
// 돌아오지 않게 replace한다. Esc와 덮개 바깥으로는 닫히지 않는다. 열리면 "확인"이 초점을 받는다.
defineProps({
  popupId: {
    type: String,
    required: true,
  },
});
</script>

<template>
  <ConfirmDialog
    title="예약 시간이 끝났어요"
    description="예약하려면 다시 줄을 서 주세요."
    icon="clock"
    tone="danger"
  >
    <RouterLink
      :to="{ name: 'popup-detail', params: { popupId } }"
      replace
      autofocus
      :class="[buttonVariants(), 'h-11 px-6']"
    >
      확인
    </RouterLink>
  </ConfirmDialog>
</template>
