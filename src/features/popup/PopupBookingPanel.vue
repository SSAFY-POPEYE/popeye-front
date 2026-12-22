<script setup>
import { computed } from 'vue';
import { ERROR_CODES } from '@/shared/api/errors.js';
import { formatCountdown, formatDateTime, formatTime } from '@/shared/time/kst.js';
import BaseButton from '@/shared/ui/BaseButton.vue';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import TicketPart from '@/shared/ui/TicketPart.vue';
import TicketSlip from '@/shared/ui/TicketSlip.vue';
import { isBookingOpen } from './popupStatus.js';

// 팝업 상세의 오른쪽 번호표 (docs/02-screens.md FN-04의 버튼 표, FN-05).
// 시안 PopupDetail(오픈 전), PopupDetailGuest(로그인 안 함), PopupDetailOpen(줄 서기),
// PopupDetailIssuing(번호표 발급 중), PopupDetailFailing(30초 넘게 실패), PopupDetailReserved.
// 판단 순서: 이미 예약함 → 오픈 전 → 오픈 뒤. 오픈 여부는 서버 시각으로만 정하고, 캐시된 status
// (매진 포함)로 버튼을 끄지 않는다. 오픈 시각이 되면 새로고침 없이 바뀌고, 이때 요청을 보내지 않는다.
// 줄 서기 요청은 부모가 한다 (features/queue/useJoinQueue.js). 이 상자는 누른 것을 알린다.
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
  /** 번호표를 받는 중 (누르는 순간 켜진다) */
  joining: {
    type: Boolean,
    default: false,
  },
  /** 다시 시도하는 중이거나 30초 넘게 실패할 때의 안내 ({ tone, title, description }) */
  joinNotice: {
    type: Object,
    default: null,
  },
  /** 다시 보내지 않는 실패의 문구. 예: "아직 열리지 않았어요" */
  joinMessage: {
    type: String,
    default: '',
  },
  /** 예약 시간이 끝난 입장 권한이 있다 (API-06 ENTRY_EXPIRED). 다시 줄을 서야 한다 */
  expired: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['join']);

const isOpen = computed(() => isBookingOpen(props.popup.bookingOpensAt, props.serverNow));

const panelState = computed(() => {
  if (props.reservationTo) return 'reserved';
  return isOpen.value ? 'open' : 'before-open';
});

const remaining = computed(() => {
  return formatCountdown(Date.parse(props.popup.bookingOpensAt) - props.serverNow);
});

const EXPIRED_MESSAGE = ERROR_CODES.ENTRY_EXPIRED.message;

const HEAD_CLASS = 'flex flex-col gap-2';
const LABEL_CLASS = 'text-[15px] font-semibold text-muted-foreground';
const TITLE_CLASS = 'text-[26px] leading-tight font-extrabold tracking-tight';
const NOTE_CLASS = 'text-[15px] text-muted-foreground';
const BODY_CLASS = 'flex flex-col gap-4';
const SMALL_CLASS = 'text-[13px] text-muted-foreground';

const onJoin = () => {
  emit('join');
};
</script>

<template>
  <TicketSlip role="complementary">
    <template v-if="panelState === 'reserved'">
      <TicketPart :class="HEAD_CLASS">
        <p :class="LABEL_CLASS">
          내 예약
        </p>
        <p :class="TITLE_CLASS">
          이미 예약한 팝업이에요
        </p>
      </TicketPart>
      <TicketPart :class="BODY_CLASS">
        <ButtonLink
          :to="reservationTo"
          variant="secondary"
          block
        >
          내 예약 보기
        </ButtonLink>
      </TicketPart>
    </template>

    <template v-else-if="panelState === 'before-open'">
      <TicketPart :class="HEAD_CLASS">
        <p :class="LABEL_CLASS">
          예약 오픈까지
        </p>
        <!-- 1초마다 바뀌는 숫자라 aria-live를 붙이지 않는다 (05-design 6절) -->
        <p class="text-[56px] leading-none font-extrabold tracking-tighter nums">
          {{ remaining }}
        </p>
        <p :class="NOTE_CLASS">
          {{ formatDateTime(popup.bookingOpensAt) }}에 열려요. 남은 시간은 서버 시각으로 계산해요.
        </p>
      </TicketPart>
      <TicketPart :class="BODY_CLASS">
        <BaseButton
          disabled
          block
        >
          {{ formatTime(popup.bookingOpensAt) }}에 열려요
        </BaseButton>
        <!-- 오픈 전에 줄 서기를 눌렀다가 QUEUE_NOT_OPEN을 받은 경우 -->
        <NoticeBand
          v-if="joinMessage"
          tone="error"
          :title="joinMessage"
        />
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
      </TicketPart>
    </template>

    <template v-else>
      <TicketPart :class="HEAD_CLASS">
        <p :class="LABEL_CLASS">
          예약이 열렸어요
        </p>
        <p :class="TITLE_CLASS">
          받은 순서대로 번호표를 드려요
        </p>
        <p :class="NOTE_CLASS">
          차례가 오면 예약 화면에 들어가요. 5분 안에 시간대를 골라 예약해 주세요.
        </p>
      </TicketPart>
      <TicketPart :class="BODY_CLASS">
        <template v-if="isLoggedIn">
          <NoticeBand
            v-if="expired && !joining"
            tone="error"
            :title="EXPIRED_MESSAGE"
          />
          <BaseButton
            icon="ticket"
            block
            :busy="joining"
            busy-text="번호표 발급 중"
            @click="onJoin"
          >
            {{ expired ? '다시 줄 서기' : '줄 서기' }}
          </BaseButton>
          <NoticeBand
            v-if="joinNotice"
            :tone="joinNotice.tone"
            :title="joinNotice.title"
            :description="joinNotice.description"
          />
          <NoticeBand
            v-else-if="joinMessage"
            tone="error"
            :title="joinMessage"
          />
          <p
            v-else
            :class="SMALL_CLASS"
          >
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
          <p :class="SMALL_CLASS">
            로그인하면 이 화면으로 돌아와요.
          </p>
        </template>
      </TicketPart>
    </template>
  </TicketSlip>
</template>
