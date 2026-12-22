<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/shadcn/card/index.js';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/shadcn/table/index.js';
import {
  formatDateTime,
  formatMonthDay,
  formatPeriod,
  formatTimeRange,
  kstDateOf,
} from '@/shared/time/kst.js';
import { useServerNow } from '@/shared/time/useServerNow.js';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import EmptyState from '@/shared/ui/EmptyState.vue';
import InfoList from '@/shared/ui/InfoList.vue';
import LoadFailed from '@/shared/ui/LoadFailed.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import PageBreadcrumb from '@/shared/ui/PageBreadcrumb.vue';
import PageSkeleton from '@/shared/ui/PageSkeleton.vue';
import StatusBadge from '@/shared/ui/StatusBadge.vue';
import { usePausedNotice } from '@/shared/ui/failureNotice.js';
import { useLoadFailed } from '@/shared/ui/loadFailed.js';
import { hostStatus, maxVisitors } from './hostFormat.js';
import { useHostPopup } from './hostQueries.js';

// FN-12 관리하는 팝업 상세 (docs/02-screens.md). 시안 HostDetail.
// 등록한 정보와 시간대별 정원을 보여준다. 예약자 명단과 실시간 현황은 없다 (2차).
// 다른 회원의 팝업은 없는 팝업과 같은 404 POPUP_NOT_FOUND다 (03-api API-17).

const SLOT_COLUMNS = ['날짜', '시간대', '정원', '최대 방문 인원'];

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
    <PageBreadcrumb
      :parent="{ label: '팝업 관리', to: { name: 'host-popup-list' } }"
      :current="popup?.name"
    />

    <template v-if="popup">
      <div class="flex flex-col items-start gap-3">
        <StatusBadge
          v-if="status"
          :tone="status.tone"
          :label="status.label"
        />
        <h1 class="text-3xl leading-tight font-bold tracking-tight">
          {{ popup.name }}
        </h1>
      </div>

      <div class="flex flex-wrap items-start gap-6">
        <Card class="min-w-0 flex-[1_1_380px]">
          <CardHeader>
            <CardTitle class="text-lg font-semibold">
              <h2>등록한 정보</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <InfoList :rows="infoRows" />
          </CardContent>
        </Card>

        <Card class="min-w-0 flex-[1_1_460px]">
          <CardHeader>
            <CardTitle class="text-lg font-semibold">
              <h2>시간대별 정원</h2>
            </CardTitle>
            <CardDescription>
              정원은 예약 건수예요. 최대 방문 인원은 정원 × (1 + 최대 동반 인원)이에요.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table
              aria-label="시간대별 정원"
              class="min-w-[420px] nums"
            >
              <TableHeader>
                <TableRow>
                  <TableHead
                    v-for="column in SLOT_COLUMNS"
                    :key="column"
                    scope="col"
                    class="text-muted-foreground"
                  >
                    {{ column }}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow
                  v-for="row in slotRows"
                  :key="row.slotId"
                >
                  <TableCell class="py-3">
                    {{ row.date }}
                  </TableCell>
                  <TableCell class="py-3">
                    {{ row.time }}
                  </TableCell>
                  <TableCell class="py-3">
                    {{ row.capacity }}
                  </TableCell>
                  <TableCell class="py-3">
                    {{ row.visitors }}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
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

    <PageSkeleton
      v-else
      kind="detail"
    />
  </div>
</template>
