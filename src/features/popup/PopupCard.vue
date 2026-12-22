<script setup>
import { computed } from 'vue';
import { formatDateTime, formatPeriod } from '@/shared/time/kst.js';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/shared/shadcn/card/index.js';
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
    class="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
  >
    <Card class="h-full gap-4 transition-shadow group-hover:shadow-md">
      <CardHeader class="gap-3">
        <StatusBadge
          v-if="status"
          :tone="status.tone"
          :label="status.label"
        />
        <CardTitle class="text-lg font-semibold">
          <h2>{{ popup.name }}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent class="flex flex-col gap-1.5 text-muted-foreground">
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
      </CardContent>
      <CardFooter class="mt-auto justify-between gap-2 border-t pt-4!">
        <span
          v-if="isUpcoming"
          class="flex items-center gap-2 font-medium nums"
        >
          <AppIcon
            name="clock"
            :size="16"
          />
          <span>{{ formatDateTime(popup.bookingOpensAt) }} 오픈</span>
        </span>
        <span v-else />
        <AppIcon
          name="chevron-right"
          :size="18"
          class="text-muted-foreground transition-transform group-hover:translate-x-0.5"
        />
      </CardFooter>
    </Card>
  </RouterLink>
</template>
