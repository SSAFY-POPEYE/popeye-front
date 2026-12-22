<script setup>
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { Card } from '@/shared/shadcn/card/index.js';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/shadcn/table/index.js';
import { formatDateTime, formatPeriod } from '@/shared/time/kst.js';
import { useServerNow } from '@/shared/time/useServerNow.js';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import EmptyState from '@/shared/ui/EmptyState.vue';
import LoadFailed from '@/shared/ui/LoadFailed.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import PageNav from '@/shared/ui/PageNav.vue';
import PageSkeleton from '@/shared/ui/PageSkeleton.vue';
import StatusBadge from '@/shared/ui/StatusBadge.vue';
import { usePausedNotice } from '@/shared/ui/failureNotice.js';
import { useLoadFailed } from '@/shared/ui/loadFailed.js';
import { hostStatus } from './hostFormat.js';
import { useHostPopups } from './hostQueries.js';

// FN-12 관리하는 팝업 목록 (docs/02-screens.md). 시안 HostList, HostEmpty.
// 운영이 끝난 팝업도 나온다. 화면 조회라 실패해도 자동으로 다시 조회하지 않는다.

const COLUMNS = ['이름', '운영 기간', '예약 오픈 시각', '상태'];

const route = useRoute();

/** 주소의 ?page=N (1부터). 숫자가 아니거나 1보다 작으면 1쪽 */
const page = computed(() => {
  const value = Number.parseInt(String(route.query.page ?? ''), 10);
  return Number.isInteger(value) && value >= 1 ? value : 1;
});

const hostPopups = useHostPopups(page);
const {
  data,
  isFetching,
  isPlaceholderData,
  refetch,
} = hostPopups;
const loadFailed = useLoadFailed(hostPopups);
// 연결이 끊겨 이 쪽의 목록을 받지 못하고 멈춰 있으면 오프라인 안내 (FN-11, F-57)
const offlineNotice = usePausedNotice(hostPopups);

const serverNow = useServerNow();

const items = computed(() => (Array.isArray(data.value?.items) ? data.value.items : []));
const totalPages = computed(() => data.value?.totalPages ?? 0);
const isEmpty = computed(() => Boolean(data.value) && items.value.length === 0);

const rows = computed(() => items.value.map((popup) => ({
  popupId: popup.popupId,
  name: popup.name,
  period: formatPeriod(popup.operationStartDate, popup.operationEndDate, serverNow.value),
  opensAt: formatDateTime(popup.bookingOpensAt),
  status: hostStatus(popup, serverNow.value),
})));

const linkFor = (number) => ({
  name: 'host-popup-list',
  query: number > 1 ? { page: String(number) } : {},
});

// 응답을 기다리는 동안 다시 눌러도 요청을 새로 보내지 않고 기다리던 요청을 쓴다
const retry = () => {
  refetch({ cancelRefetch: false });
};

// 다른 쪽으로 옮기면 목록 맨 위부터 보이게 한다
watch(page, () => {
  window.scrollTo({ top: 0 });
});
</script>

<template>
  <div class="flex flex-col gap-7">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex flex-col gap-1.5">
        <h1 class="text-3xl leading-tight font-bold tracking-tight">
          팝업 관리
        </h1>
        <p class="text-muted-foreground">
          내가 등록한 팝업이에요.
        </p>
      </div>
      <!-- 비어 있으면 안내 상자 안의 버튼만 둔다 (시안 HostEmpty) -->
      <ButtonLink
        v-if="!isEmpty"
        :to="{ name: 'host-popup-new' }"
        icon="plus"
      >
        팝업 등록
      </ButtonLink>
    </div>

    <NoticeBand
      v-if="offlineNotice"
      :tone="offlineNotice.tone"
      :title="offlineNotice.title"
    />
    <template v-if="data">
      <template v-if="rows.length > 0">
        <Card
          class="py-0"
          :aria-busy="isPlaceholderData || undefined"
        >
          <Table
            aria-label="내가 등록한 팝업"
            class="min-w-[640px] nums"
          >
            <TableHeader class="bg-muted/50">
              <TableRow>
                <TableHead
                  v-for="column in COLUMNS"
                  :key="column"
                  scope="col"
                  class="h-11 px-4 text-muted-foreground"
                >
                  {{ column }}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow
                v-for="row in rows"
                :key="row.popupId"
              >
                <TableCell class="px-4 py-3.5">
                  <RouterLink
                    :to="{ name: 'host-popup-detail', params: { popupId: row.popupId } }"
                    class="font-semibold text-link underline-offset-4 hover:underline"
                  >
                    {{ row.name }}
                  </RouterLink>
                </TableCell>
                <TableCell class="px-4 py-3.5">
                  {{ row.period }}
                </TableCell>
                <TableCell class="px-4 py-3.5">
                  {{ row.opensAt }}
                </TableCell>
                <TableCell class="px-4 py-3.5">
                  <StatusBadge
                    v-if="row.status"
                    :tone="row.status.tone"
                    :label="row.status.label"
                  />
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </Card>
        <PageNav
          v-if="totalPages > 1"
          :page="page"
          :total-pages="totalPages"
          :link-for="linkFor"
        />
      </template>
      <EmptyState
        v-else
        icon="plus"
        title="아직 등록한 팝업이 없어요"
      >
        <ButtonLink
          :to="{ name: 'host-popup-new' }"
          icon="plus"
        >
          팝업 등록
        </ButtonLink>
      </EmptyState>
    </template>
    <LoadFailed
      v-else-if="loadFailed"
      title="목록을 불러오지 못했어요"
      :retrying="isFetching"
      @retry="retry"
    />
    <PageSkeleton
      v-else-if="!offlineNotice"
      kind="rows"
    />
  </div>
</template>
