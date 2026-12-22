<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { formatVisit } from '@/shared/time/kst.js';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/shared/shadcn/card/index.js';
import AppIcon from '@/shared/ui/AppIcon.vue';
import BookingSteps from '@/shared/ui/BookingSteps.vue';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import EmptyState from '@/shared/ui/EmptyState.vue';
import InfoList from '@/shared/ui/InfoList.vue';
import LoadFailed from '@/shared/ui/LoadFailed.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import PageSkeleton from '@/shared/ui/PageSkeleton.vue';
import { usePausedNotice } from '@/shared/ui/failureNotice.js';
import { useLoadFailed } from '@/shared/ui/loadFailed.js';
import { useReservation } from './reservationQueries.js';

// FN-10 예약 완료 (docs/02-screens.md). 시안 Complete.
// 서버가 저장을 끝냈다는 응답을 받은 뒤에만 이 화면으로 온다 (예약 화면이 replace로 보낸다).
// 새로고침하거나 주소로 들어와도 API-13으로 같은 예약을 보여준다. 뒤로 가면 예약 화면이 아니라 상세다.

const route = useRoute();
const reservationId = computed(() => String(route.params.reservationId));

const reservationQuery = useReservation(reservationId);
const {
  data: reservation,
  error,
  isFetching,
  refetch,
} = reservationQuery;
const loadFailed = useLoadFailed(reservationQuery);
// 연결이 끊겨 받은 예약 없이 멈춰 있으면 오프라인 안내 (FN-11, F-57)
const offlineNotice = usePausedNotice(reservationQuery);

// 없는 예약과 다른 회원의 예약은 같은 응답이다 (03-api API-13)
const notFound = computed(() => error.value?.code === 'RESERVATION_NOT_FOUND');

const rows = computed(() => {
  if (!reservation.value) return [];
  const { reservationNumber, popup, timeSlot } = reservation.value;
  const visit = timeSlot?.startsAt && timeSlot?.endsAt
    ? formatVisit(timeSlot.startsAt, timeSlot.endsAt)
    : '';
  return [
    { label: '예약 번호', value: reservationNumber },
    { label: '팝업', value: popup?.name ?? '' },
    { label: '장소', value: popup?.location ?? '' },
    { label: '방문 날짜와 시간대', value: visit },
  ];
});

// 응답을 기다리는 동안 다시 눌러도 요청을 새로 보내지 않고 기다리던 요청을 쓴다
const retry = () => {
  refetch({ cancelRefetch: false });
};
</script>

<template>
  <div class="mx-auto flex w-full max-w-[600px] flex-col gap-7">
    <template v-if="reservation">
      <BookingSteps :step="5" />
      <Card class="py-8">
        <CardHeader class="gap-2 px-8">
          <span
            class="mb-3 flex size-12 items-center justify-center rounded-full bg-primary
              text-primary-foreground"
          >
            <AppIcon
              name="check"
              :size="26"
            />
          </span>
          <CardTitle class="text-3xl leading-tight font-bold tracking-tight">
            <h1>예약이 완료됐어요</h1>
          </CardTitle>
          <CardDescription class="text-base">
            예약 정보는 마이페이지에서 다시 볼 수 있어요.
          </CardDescription>
        </CardHeader>
        <CardContent class="px-8">
          <InfoList
            :rows="rows"
            spread
          />
        </CardContent>
        <CardFooter class="flex-wrap gap-2.5 px-8">
          <ButtonLink
            class="flex-[1_1_200px]"
            :to="{ name: 'my' }"
          >
            마이페이지로
          </ButtonLink>
          <ButtonLink
            class="flex-[1_1_200px]"
            :to="{ name: 'popup-list' }"
            variant="secondary"
          >
            팝업 목록
          </ButtonLink>
        </CardFooter>
      </Card>
    </template>

    <EmptyState
      v-else-if="notFound"
      icon="search"
      title="찾을 수 없는 예약이에요"
    >
      <ButtonLink :to="{ name: 'my' }">
        마이페이지로
      </ButtonLink>
    </EmptyState>

    <NoticeBand
      v-else-if="offlineNotice"
      :tone="offlineNotice.tone"
      :title="offlineNotice.title"
    />

    <LoadFailed
      v-else-if="loadFailed"
      title="예약 정보를 불러오지 못했어요"
      description="완료된 예약은 그대로 있어요."
      :retrying="isFetching"
      @retry="retry"
    />

    <PageSkeleton
      v-else
      kind="rows"
    />
  </div>
</template>
