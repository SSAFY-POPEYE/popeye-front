<script setup>
import { computed } from 'vue';
import { formatCountdown, formatDateTime, formatTime } from '@/shared/time/kst.js';
import BaseButton from '@/shared/ui/BaseButton.vue';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import { isBookingOpen } from './popupStatus.js';

// 팝업 상세의 오른쪽 상자 (docs/02-screens.md FN-04의 버튼 표).
// 시안 PopupDetail(오픈 전), PopupDetailGuest(로그인 안 함), PopupDetailOpen(줄 서기), PopupDetailReserved.
// 판단 순서: 이미 예약함 → 오픈 전 → 오픈 뒤. 오픈 여부는 서버 시각으로만 정하고, 캐시된 status
// (매진 포함)로 버튼을 끄지 않는다. 오픈 시각이 되면 새로고침 없이 바뀌고, 이때 요청을 보내지 않는다.
const props = defineProps({
  /** API-04의 data (endpoints.js PopupDetail) */
  popup: {
    type: Object,
    required: true,
  },
  /** 지금의 서버 시각 (useServerNow) */
  serverNow: {
    type: Number,
    required: true,
  },
  isLoggedIn: {
    type: Boolean,
    required: true,
  },
  /** 이미 예약했으면 내 예약 화면의 위치. 아니면 null */
  reservationTo: {
    type: Object,
    default: null,
  },
  /** 로그인 화면의 위치. 로그인하면 이 화면으로 돌아온다 */
  loginTo: {
    type: Object,
    required: true,
  },
});

const isOpen = computed(() => isBookingOpen(props.popup.bookingOpensAt, props.serverNow));

const panelState = computed(() => {
  if (props.reservationTo) return 'reserved';
  return isOpen.value ? 'open' : 'before-open';
});

const remaining = computed(() => {
  return formatCountdown(Date.parse(props.popup.bookingOpensAt) - props.serverNow);
});

const LABEL_CLASS = 'text-sm font-semibold text-text-muted';
const TITLE_CLASS = 'text-[22px] leading-[1.35] font-bold tracking-[-0.01em]';
</script>

<template>
  <aside class="flex flex-col gap-4 rounded-card border border-border bg-surface p-7">
    <template v-if="panelState === 'reserved'">
      <p :class="LABEL_CLASS">
        내 예약
      </p>
      <p :class="TITLE_CLASS">
        이미 예약한 팝업이에요
      </p>
      <ButtonLink
        :to="reservationTo"
        variant="secondary"
        block
      >
        내 예약 보기
      </ButtonLink>
    </template>

    <template v-else-if="panelState === 'before-open'">
      <p :class="LABEL_CLASS">
        예약 오픈까지
      </p>
      <!-- 1초마다 바뀌는 숫자라 aria-live를 붙이지 않는다 (05-design 6절) -->
      <p class="text-[52px] leading-[1.1] font-bold tracking-[-0.03em] nums">
        {{ remaining }}
      </p>
      <p class="text-sm text-text-sub">
        {{ formatDateTime(popup.bookingOpensAt) }}에 열려요. 남은 시간은 서버 시각으로 계산해요.
      </p>
      <BaseButton
        disabled
        block
      >
        {{ formatTime(popup.bookingOpensAt) }}에 열려요
      </BaseButton>
      <template v-if="!isLoggedIn">
        <NoticeBand
          title="미리 로그인해 두세요"
          description="오픈하면 바로 줄을 설 수 있어요."
        />
        <ButtonLink
          :to="loginTo"
          variant="secondary"
          block
        >
          로그인
        </ButtonLink>
      </template>
    </template>

    <template v-else>
      <p :class="LABEL_CLASS">
        예약이 열렸어요
      </p>
      <p :class="TITLE_CLASS">
        받은 순서대로 번호표를 드려요
      </p>
      <p class="text-sm text-text-sub">
        차례가 오면 예약 화면에 들어가요. 5분 안에 시간대를 골라 예약해 주세요.
      </p>
      <template v-if="isLoggedIn">
        <!-- 누르는 동작(API-07, 번호표 발급)은 4단계 FN-05에서 붙인다 -->
        <BaseButton
          icon="ticket"
          block
        >
          줄 서기
        </BaseButton>
        <p class="text-[13px] text-text-muted">
          번호표는 한 사람에 한 장이에요.
        </p>
      </template>
      <template v-else>
        <ButtonLink
          :to="loginTo"
          block
        >
          로그인하고 줄 서기
        </ButtonLink>
        <p class="text-[13px] text-text-muted">
          로그인하면 이 화면으로 돌아와요.
        </p>
      </template>
    </template>
  </aside>
</template>
