<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import {
  formatDateTime,
  formatMonthDay,
  formatPeriod,
  formatTimeRange,
  kstDateOf,
} from '@/shared/time/kst.js';
import { useServerNow } from '@/shared/time/useServerNow.js';
import AppIcon from '@/shared/ui/AppIcon.vue';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import EmptyState from '@/shared/ui/EmptyState.vue';
import LoadFailed from '@/shared/ui/LoadFailed.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import StatusBadge from '@/shared/ui/StatusBadge.vue';
import { usePausedNotice } from '@/shared/ui/failureNotice.js';
import { useLoadFailed } from '@/shared/ui/loadFailed.js';
import { hostStatus, maxVisitors } from './hostFormat.js';
import { useHostPopup } from './hostQueries.js';

// FN-12 관리하는 팝업 상세 (docs/02-screens.md). 시안 HostDetail.
// 등록한 정보와 시간대별 정원을 보여준다. 예약자 명단과 실시간 현황은 없다 (2차).
// 다른 회원의 팝업은 없는 팝업과 같은 404 POPUP_NOT_FOUND다 (03-api API-17).

const SLOT_COLUMNS = ['날짜', '시간대', '정원', '최대 방문 인원'];
const HEAD_CLASS = 'border-b border-border bg-surface-sub px-4 py-3 text-left text-[13px]'
  + ' font-semibold whitespace-nowrap text-text-muted';
const CELL_CLASS = 'border-b border-border p-4 text-[15px] whitespace-nowrap';
const SECTION_TITLE_CLASS = 'text-xl leading-[1.35] font-bold tracking-[-0.01em]';

const route = useRoute();
const popupId = computed(() => String(route.params.popupId));

const hostPopup = useHostPopup(popupId);
const {
  data: popup,
  error,
  isFetching,
  refetch,
} = hostPopup;
const loadFailed = useLoadFailed(hostPopup);
// 연결이 끊겨 받은 상세 없이 멈춰 있으면 오프라인 안내 (FN-11, F-57)
const offlineNotice = usePausedNotice(hostPopup);

const notFound = computed(() => error.value?.code === 'POPUP_NOT_FOUND');

const serverNow = useServerNow();
const status = computed(() => (popup.value ? hostStatus(popup.value, serverNow.value) : null));

const companions = computed(() => {
  const value = popup.value?.maxCompanions;
  return Number.isInteger(value) ? value : 0;
});

const infoRows = computed(() => {
  if (!popup.value) return [];
  const {
    location,
    description,
    operationStartDate,
    operationEndDate,
    bookingOpensAt,
  } = popup.value;
  return [
    { icon: 'location', label: '장소', value: location },
    { icon: 'info', label: '소개', value: description },
    {
      icon: 'calendar',
      label: '운영 기간',
      value: formatPeriod(operationStartDate, operationEndDate, serverNow.value),
    },
    { icon: 'clock', label: '예약 오픈', value: formatDateTime(bookingOpensAt) },
    { icon: 'users', label: '최대 동반 인원', value: `${companions.value}명` },
  ];
});

const slotRows = computed(() => {
  const list = Array.isArray(popup.value?.timeSlots) ? popup.value.timeSlots : [];
  return [...list]
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .map((timeSlot) => {
      const capacity = Number.isInteger(timeSlot.capacity) ? timeSlot.capacity : null;
      return {
        slotId: timeSlot.slotId,
        date: formatMonthDay(kstDateOf(timeSlot.startsAt)),
        time: formatTimeRange(timeSlot.startsAt, timeSlot.endsAt),
        capacity: capacity === null ? '–' : `${capacity}건`,
        visitors: capacity === null ? '–' : `${maxVisitors(capacity, companions.value)}명`,
      };
    });
});

// 응답을 기다리는 동안 다시 눌러도 요청을 새로 보내지 않고 기다리던 요청을 쓴다
const retry = () => {
  refetch({ cancelRefetch: false });
};
</script>

<template>
  <div class="flex flex-col gap-7">
    <RouterLink
      :to="{ name: 'host-popup-list' }"
      class="inline-flex min-h-11 items-center gap-1 self-start text-[15px] font-medium
        text-text-sub"
    >
      <AppIcon
        name="chevron-left"
        :size="18"
      />
      <span>팝업 관리</span>
    </RouterLink>

    <template v-if="popup">
      <div class="flex flex-col items-start gap-3">
        <StatusBadge
          v-if="status"
          :tone="status.tone"
          :label="status.label"
        />
        <h1 class="text-[32px] leading-[1.25] font-bold tracking-[-0.02em]">
          {{ popup.name }}
        </h1>
      </div>

      <div class="flex flex-wrap items-start gap-8">
        <section class="flex min-w-0 flex-[1_1_380px] flex-col gap-3.5">
          <h2 :class="SECTION_TITLE_CLASS">
            등록한 정보
          </h2>
          <dl class="border-b border-border nums">
            <div
              v-for="row in infoRows"
              :key="row.label"
              class="flex items-start gap-3 border-t border-border py-3.5"
            >
              <span class="flex pt-[3px] text-text-muted">
                <AppIcon
                  :name="row.icon"
                  :size="18"
                />
              </span>
              <dt class="w-[124px] flex-none text-[15px] text-text-muted">
                {{ row.label }}
              </dt>
              <!-- 등록한 글은 글자로만 넣는다. 줄바꿈은 살린다 -->
              <dd class="min-w-0 text-[15px] font-medium whitespace-pre-line">
                {{ row.value }}
              </dd>
            </div>
          </dl>
        </section>

        <section class="flex min-w-0 flex-[1_1_460px] flex-col gap-3.5">
          <h2 :class="SECTION_TITLE_CLASS">
            시간대별 정원
          </h2>
          <div class="overflow-x-auto rounded-card border border-border bg-surface">
            <table
              aria-label="시간대별 정원"
              class="w-full min-w-[420px] border-collapse nums"
            >
              <thead>
                <tr>
                  <th
                    v-for="column in SLOT_COLUMNS"
                    :key="column"
                    scope="col"
                    :class="HEAD_CLASS"
                  >
                    {{ column }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in slotRows"
                  :key="row.slotId"
                >
                  <td :class="CELL_CLASS">
                    {{ row.date }}
                  </td>
                  <td :class="CELL_CLASS">
                    {{ row.time }}
                  </td>
                  <td :class="CELL_CLASS">
                    {{ row.capacity }}
                  </td>
                  <td :class="CELL_CLASS">
                    {{ row.visitors }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="text-sm text-text-muted">
            정원은 예약 건수예요. 최대 방문 인원은 정원 × (1 + 최대 동반 인원)이에요.
          </p>
        </section>
      </div>
    </template>

    <EmptyState
      v-else-if="notFound"
      icon="search"
      title="찾을 수 없는 팝업이에요"
    >
      <ButtonLink :to="{ name: 'host-popup-list' }">
        팝업 관리 목록으로
      </ButtonLink>
    </EmptyState>

    <NoticeBand
      v-else-if="offlineNotice"
      :tone="offlineNotice.tone"
      :title="offlineNotice.title"
    />

    <LoadFailed
      v-else-if="loadFailed"
      title="팝업 정보를 불러오지 못했어요"
      :retrying="isFetching"
      @retry="retry"
    />
  </div>
</template>
