<script setup>
import { computed } from 'vue';
import { formatDateTime, formatPeriod } from '@/shared/time/kst.js';
import AppIcon from '@/shared/ui/AppIcon.vue';
import StatusBadge from '@/shared/ui/StatusBadge.vue';
import { displayStatus } from './popupStatus.js';

// 팝업 목록의 카드 하나 (시안 Main). 카드 전체가 상세로 가는 링크다.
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
const period = computed(() => {
  const { operationStartDate, operationEndDate } = props.popup;
  return formatPeriod(operationStartDate, operationEndDate, props.serverNow);
});
</script>

<template>
  <RouterLink
    :to="{ name: 'popup-detail', params: { popupId: popup.popupId } }"
    class="flex min-h-[216px] flex-col gap-3.5 rounded-card border border-border bg-surface p-[22px]
      text-text focus-visible:outline-2 focus-visible:outline-offset-2
      focus-visible:outline-primary-text"
  >
    <div
      v-if="status"
      class="flex"
    >
      <StatusBadge
        :tone="status.tone"
        :label="status.label"
      />
    </div>
    <h2 class="text-xl leading-[1.35] font-bold tracking-[-0.01em]">
      {{ popup.name }}
    </h2>
    <div class="flex flex-col gap-1.5 text-sm text-text-sub">
      <p class="flex items-center gap-2">
        <AppIcon
          name="location"
          :size="16"
        />
        <span>{{ popup.location }}</span>
      </p>
      <p class="flex items-center gap-2 nums">
        <AppIcon
          name="calendar"
          :size="16"
        />
        <span>{{ period }}</span>
      </p>
    </div>
    <div
      class="mt-auto flex min-h-9 items-center justify-between gap-2 border-t border-border pt-3.5
        text-sm"
    >
      <span
        v-if="isUpcoming"
        class="flex items-center gap-2 font-semibold nums"
      >
        <AppIcon
          name="clock"
          :size="16"
        />
        <span>{{ formatDateTime(popup.bookingOpensAt) }} 오픈</span>
      </span>
      <span v-else />
      <span class="flex text-text-muted">
        <AppIcon
          name="chevron-right"
          :size="18"
        />
      </span>
    </div>
  </RouterLink>
</template>
