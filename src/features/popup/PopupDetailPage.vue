<script setup>
import { computed, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useRoute } from 'vue-router';
import { getServerTime } from '@/shared/api/endpoints.js';
import { MY_STATUS } from '@/shared/api/myStatus.js';
import { useAuthStore } from '@/shared/auth/authStore.js';
import { loginLocation } from '@/shared/auth/redirect.js';
import { formatDateTime, formatPeriod } from '@/shared/time/kst.js';
import { serverClock } from '@/shared/time/serverClock.js';
import { useServerNow } from '@/shared/time/useServerNow.js';
import AppIcon from '@/shared/ui/AppIcon.vue';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import EmptyState from '@/shared/ui/EmptyState.vue';
import LoadFailed from '@/shared/ui/LoadFailed.vue';
import StatusBadge from '@/shared/ui/StatusBadge.vue';
import PopupBookingPanel from './PopupBookingPanel.vue';
import PopupVisitSlots from './PopupVisitSlots.vue';
import { useLoadFailed, useMyStatusOnDetail, usePopupDetail } from './popupQueries.js';
import { displayStatus } from './popupStatus.js';

// FN-04 팝업 상세 (docs/02-screens.md). 로그인하지 않아도 볼 수 있다.
// 시안 PopupDetail, PopupDetailOpen, PopupDetailGuest, PopupDetailReserved, NotFound.

const route = useRoute();
const popupId = computed(() => String(route.params.popupId));

const { isLoggedIn } = storeToRefs(useAuthStore());

const popupDetail = usePopupDetail(popupId);
const {
  data: popup,
  error,
  isFetching,
  refetch,
} = popupDetail;
const loadFailed = useLoadFailed(popupDetail);

// 로그인했으면 상세를 받은 뒤 한 번 불러 "이미 예약함"을 안다 (06-open-questions C-9).
// 없는 팝업에는 부르지 않는다. 응답 전이거나 실패하면 "줄 서기" 쪽으로 그린다.
const { data: myStatus } = useMyStatusOnDetail(
  popupId,
  () => isLoggedIn.value && Boolean(popup.value),
);

// 팝업 상세에 들어올 때 서버 시각을 다시 맞춘다 (docs/04-resilience.md 5절).
// 상세에서 다른 상세로 옮기면 라우터가 이 화면을 다시 쓰므로 popupId가 바뀔 때마다 맞춘다
watch(popupId, () => {
  serverClock.sync(getServerTime);
}, { immediate: true });
const serverNow = useServerNow();

const status = computed(() => (popup.value ? displayStatus(popup.value, serverNow.value) : null));

const notFound = computed(() => error.value?.code === 'POPUP_NOT_FOUND');

const infoRows = computed(() => {
  if (!popup.value) return [];
  const {
    location,
    operationStartDate,
    operationEndDate,
    bookingOpensAt,
    maxCompanions,
  } = popup.value;
  return [
    { icon: 'location', label: '장소', value: location },
    { icon: 'calendar', label: '운영 기간', value: formatPeriod(operationStartDate, operationEndDate) },
    { icon: 'clock', label: '예약 오픈', value: formatDateTime(bookingOpensAt) },
    { icon: 'users', label: '최대 동반 인원', value: `${maxCompanions}명` },
  ];
});

const hasTimeSlots = computed(() => {
  return Array.isArray(popup.value?.timeSlots) && popup.value.timeSlots.length > 0;
});

/** 이미 예약했으면 그 예약의 화면 (myStatus.js의 표). 아니면 null */
const reservationTo = computed(() => {
  if (myStatus.value?.code !== 'RESERVATION_CONFIRMED') return null;
  return MY_STATUS.RESERVATION_CONFIRMED.location(popupId.value, myStatus.value.data);
});

const loginTo = computed(() => loginLocation(route.fullPath));

// 응답을 기다리는 동안 다시 눌러도 요청을 새로 보내지 않고 기다리던 요청을 쓴다
const retry = () => {
  refetch({ cancelRefetch: false });
};
</script>

<template>
  <div class="flex flex-col gap-7">
    <RouterLink
      :to="{ name: 'popup-list' }"
      class="inline-flex min-h-11 items-center gap-1 self-start text-[15px] font-medium
        text-text-sub"
    >
      <AppIcon
        name="chevron-left"
        :size="18"
      />
      <span>팝업 목록</span>
    </RouterLink>

    <div
      v-if="popup"
      class="flex flex-wrap items-start gap-10"
    >
      <div class="flex min-w-0 flex-[999_1_520px] flex-col gap-7">
        <div class="flex flex-col items-start gap-3">
          <StatusBadge
            v-if="status"
            :tone="status.tone"
            :label="status.label"
          />
          <h1 class="text-[34px] leading-[1.25] font-bold tracking-[-0.02em]">
            {{ popup.name }}
          </h1>
          <!-- 소개는 글자로만 넣는다. 줄바꿈은 살린다 -->
          <p class="max-w-[600px] text-[17px] whitespace-pre-line text-text-sub">
            {{ popup.description }}
          </p>
        </div>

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
            <dd class="min-w-0 text-[15px] font-medium">
              {{ row.value }}
            </dd>
          </div>
        </dl>

        <PopupVisitSlots
          v-if="hasTimeSlots"
          :time-slots="popup.timeSlots"
        />
      </div>

      <PopupBookingPanel
        class="min-w-0 flex-[1_1_340px]"
        :popup="popup"
        :server-now="serverNow"
        :is-logged-in="isLoggedIn"
        :reservation-to="reservationTo"
        :login-to="loginTo"
      />
    </div>

    <EmptyState
      v-else-if="notFound"
      icon="search"
      title="찾을 수 없는 팝업이에요"
    >
      <ButtonLink :to="{ name: 'popup-list' }">
        팝업 목록으로
      </ButtonLink>
    </EmptyState>

    <LoadFailed
      v-else-if="loadFailed"
      title="팝업 정보를 불러오지 못했어요"
      :retrying="isFetching"
      @retry="retry"
    />
  </div>
</template>
