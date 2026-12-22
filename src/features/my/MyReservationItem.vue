<script setup>
import { computed } from 'vue';
import { formatVisit } from '@/shared/time/kst.js';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemTitle,
} from '@/shared/shadcn/item/index.js';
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
  <Item
    role="listitem"
    variant="outline"
    class="rounded-xl px-6 py-5"
  >
    <ItemContent class="min-w-0 basis-60 gap-2">
      <ItemTitle class="line-clamp-none text-base font-semibold">
        <h3>
          <RouterLink
            :to="{ name: 'popup-detail', params: { popupId: reservation.popup.popupId } }"
            class="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3
              focus-visible:ring-ring/50"
          >
            {{ reservation.popup.name }}
          </RouterLink>
        </h3>
      </ItemTitle>
      <div class="flex flex-wrap gap-x-5 gap-y-1.5 text-muted-foreground nums">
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
    </ItemContent>
    <ItemActions class="ml-auto flex-col items-end gap-0.5 nums">
      <span class="text-[13px] text-muted-foreground">예약 번호</span>
      <span class="text-[15px] font-semibold">{{ reservation.reservationNumber }}</span>
    </ItemActions>
  </Item>
</template>
