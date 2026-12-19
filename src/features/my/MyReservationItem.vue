<script setup>
import { computed } from 'vue';
import { formatVisit } from '@/shared/time/kst.js';
import AppIcon from '@/shared/ui/AppIcon.vue';

// 내 예약 한 건 (시안 My). 1차에는 취소 버튼이 없다 (B-7).
// 팝업 이름은 그 팝업의 상세로 가는 링크다 (docs/02-screens.md 1절 "다음 화면: 팝업 상세").
const props = defineProps({
  /** API-14의 items 한 건 (endpoints.js ReservationDetail) */
  reservation: {
    type: Object,
    required: true,
  },
});

const visit = computed(() => {
  const { startsAt, endsAt } = props.reservation.timeSlot ?? {};
  return startsAt && endsAt ? formatVisit(startsAt, endsAt) : '';
});
</script>

<template>
  <li
    class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-card border
      border-border bg-surface px-6 py-[22px]"
  >
    <div class="flex min-w-0 flex-col gap-2">
      <h3 class="text-lg leading-[1.35] font-bold tracking-[-0.01em]">
        <RouterLink
          :to="{ name: 'popup-detail', params: { popupId: reservation.popup.popupId } }"
          class="text-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2
            focus-visible:outline-primary-text"
        >
          {{ reservation.popup.name }}
        </RouterLink>
      </h3>
      <div class="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-text-sub nums">
        <span
          v-if="visit"
          class="flex items-center gap-1.5"
        >
          <AppIcon
            name="calendar"
            :size="16"
          />
          <span>{{ visit }}</span>
        </span>
        <span class="flex items-center gap-1.5">
          <AppIcon
            name="location"
            :size="16"
          />
          <span>{{ reservation.popup.location }}</span>
        </span>
      </div>
    </div>
    <div class="flex flex-col items-end gap-0.5 nums">
      <span class="text-[13px] text-text-muted">예약 번호</span>
      <span class="text-[15px] font-semibold">{{ reservation.reservationNumber }}</span>
    </div>
  </li>
</template>
