<script setup>
import { onMounted, ref } from 'vue';
import AppIcon from '@/shared/ui/AppIcon.vue';
import ButtonLink from '@/shared/ui/ButtonLink.vue';

// 예약 시간 만료 창 (FN-09, 시안 ReserveExpired). "확인"을 누르면 팝업 상세로 간다.
// 상세는 만료 안내와 "다시 줄 서기"를 보여준다 (06-open-questions F-35). 뒤로 가기로 예약 화면에
// 돌아오지 않게 replace한다. 창 뒤의 화면은 부모가 inert로 막는다.
defineProps({
  popupId: {
    type: String,
    required: true,
  },
});

const confirmLink = ref(null);

// 창이 열리면 "확인"에 초점을 둔다
onMounted(() => {
  confirmLink.value?.$el?.focus();
});
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-text/56 p-6">
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="reserve-expired-title"
      aria-describedby="reserve-expired-description"
      class="flex w-full max-w-[420px] flex-col gap-5 rounded-[20px] bg-surface p-8"
    >
      <span
        class="flex size-14 items-center justify-center rounded-full bg-danger-soft
          text-danger-text"
      >
        <AppIcon
          name="clock"
          :size="26"
        />
      </span>
      <div class="flex flex-col gap-2">
        <h2
          id="reserve-expired-title"
          class="text-2xl leading-[1.3] font-bold tracking-[-0.02em]"
        >
          예약 시간이 끝났어요
        </h2>
        <p
          id="reserve-expired-description"
          class="text-text-sub"
        >
          예약하려면 다시 줄을 서 주세요.
        </p>
      </div>
      <ButtonLink
        ref="confirmLink"
        :to="{ name: 'popup-detail', params: { popupId } }"
        replace
        block
      >
        확인
      </ButtonLink>
    </div>
  </div>
</template>
