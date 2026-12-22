<script setup>
import { computed } from 'vue';
import { formatDateButton, formatDateTime, formatPeriod } from '@/shared/time/kst.js';
import TicketShell from '@/shared/ui/TicketShell.vue';
import { displayStatus } from './popupStatus.js';

// 팝업 목록의 표 한 장 (번호표 디자인). 표 전체가 상세로 가는 링크다. 왼쪽 조각은 운영을 시작하는 날이다.
const props = defineProps({
  /** API-03의 items 하나 (endpoints.js PopupSummary) */
  popup: {
    type: Object,
    required: true,
  },
  /** 지금의 서버 시각 (useServerNow) */
  serverNow: {
    type: Number,
    required: true,
  },
});

const status = computed(() => displayStatus(props.popup, props.serverNow));
const isUpcoming = computed(() => status.value?.status === 'UPCOMING');
const isDone = computed(() => status.value?.tone === 'muted');
const startDay = computed(() => formatDateButton(props.popup.operationStartDate));

/** 상태 표시의 tone → 표 왼쪽 조각의 색 */
const TICKET_TONES = { primary: 'open', neutral: 'soon', muted: 'done' };
const ticketTone = computed(() => TICKET_TONES[status.value?.tone] ?? 'soon');
const period = computed(() => {
  const { operationStartDate, operationEndDate } = props.popup;
  return formatPeriod(operationStartDate, operationEndDate, props.serverNow);
});
</script>

<template>
  <RouterLink
    :to="{ name: 'popup-detail', params: { popupId: popup.popupId } }"
    class="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring"
  >
    <TicketShell
      :tone="ticketTone"
      class="transition-transform motion-safe:group-hover:-translate-y-0.5"
    >
      <template #stub>
        <span class="text-[23px] leading-none font-extrabold tracking-tight sm:text-[40px]">
          {{ startDay.label }}
        </span>
        <span class="text-[13px] font-semibold sm:text-sm">{{ startDay.weekday }}부터</span>
      </template>
      <div
        class="flex min-h-28 flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-5
          sm:px-8"
      >
        <div class="flex min-w-0 flex-col gap-1.5">
          <h2
            class="text-xl leading-snug font-bold tracking-tight sm:text-[26px]"
            :class="{ 'text-muted-foreground line-through decoration-2': isDone }"
          >
            {{ popup.name }}
          </h2>
          <p class="flex flex-wrap gap-x-4 gap-y-0.5 text-[15px] font-medium text-muted-foreground nums">
            <span>{{ popup.location }}</span>
            <span>{{ period }}</span>
          </p>
        </div>
        <p
          v-if="status"
          class="flex flex-col text-[17px] font-bold nums sm:items-end"
          :class="{ 'text-link': status.tone === 'primary', 'text-muted-foreground': isDone }"
        >
          {{ status.label }}
          <span
            v-if="isUpcoming"
            class="text-[15px] font-semibold"
          >{{ formatDateTime(popup.bookingOpensAt) }} 오픈</span>
        </p>
      </div>
    </TicketShell>
  </RouterLink>
</template>
