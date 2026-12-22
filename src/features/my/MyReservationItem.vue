<script setup>
import { computed } from 'vue';
import {
  formatDateButton,
  formatTimeRange,
  kstDateOf,
} from '@/shared/time/kst.js';
import TicketShell from '@/shared/ui/TicketShell.vue';

// 내 예약 한 건 (시안 My). 1차에는 취소 버튼이 없다 (B-7).
// 팝업 이름은 그 팝업의 상세로 가는 링크다 (docs/02-screens.md 1절 "다음 화면: 팝업 상세").
const props = defineProps({
  /** API-14의 items 한 건 (endpoints.js ReservationDetail) */
  reservation: {
    type: Object,
    required: true,
  },
});

/** 표 왼쪽 조각에 적을 방문 날짜와 시간대. 모르면 null */
const visit = computed(() => {
  const { startsAt, endsAt } = props.reservation.timeSlot ?? {};
  if (!startsAt || !endsAt) return null;
  return { ...formatDateButton(kstDateOf(startsAt)), time: formatTimeRange(startsAt, endsAt) };
});
</script>

<template>
  <TicketShell role="listitem">
    <template #stub>
      <template v-if="visit">
        <span class="text-[23px] leading-none font-extrabold tracking-tight sm:text-[40px]">
          {{ visit.label }}
        </span>
        <span class="text-[13px] font-semibold sm:text-sm">{{ visit.weekday }}</span>
      </template>
    </template>
    <div
      class="flex min-h-28 flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-5 sm:px-8"
    >
      <div class="flex min-w-0 flex-col gap-1.5">
        <h3 class="text-xl leading-snug font-bold tracking-tight sm:text-2xl">
          <RouterLink
            :to="{ name: 'popup-detail', params: { popupId: reservation.popup.popupId } }"
            class="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3
              focus-visible:ring-ring/50"
          >
            {{ reservation.popup.name }}
          </RouterLink>
        </h3>
        <p class="flex flex-wrap gap-x-4 gap-y-0.5 text-[15px] font-medium text-muted-foreground nums">
          <span v-if="visit">{{ visit.time }}</span>
          <span>{{ reservation.popup.location }}</span>
        </p>
      </div>
      <p class="flex flex-col nums sm:items-end">
        <span class="text-[13px] font-semibold text-muted-foreground">예약 번호</span>
        <span class="text-[17px] font-bold">{{ reservation.reservationNumber }}</span>
      </p>
    </div>
  </TicketShell>
</template>
