<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { formatVisit } from '@/shared/time/kst.js';
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/shadcn/card/index.js';
import BookingSteps from '@/shared/ui/BookingSteps.vue';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import FloatingNotices from '@/shared/ui/FloatingNotices.vue';
import { useLeaveQuestion, usePopupHeader } from '@/shared/ui/headerContext.js';
import ReserveCountdown from './ReserveCountdown.vue';
import ReserveExpiredDialog from './ReserveExpiredDialog.vue';
import ReserveSlotPicker from './ReserveSlotPicker.vue';
import ReserveSummary from './ReserveSummary.vue';
import { useReserveFlow } from './useReserveFlow.js';
import { useReserveSubmit } from './useReserveSubmit.js';

// FN-08 예약하기, FN-09 예약 제한 시간 (docs/02-screens.md). 시안 Reserve, ReserveLastMinute,
// ReserveJustClosed, ReserveSubmitting, ReserveUnstable, ReserveSoldOut, ReserveExpired.
// 흐름은 useReserveFlow.js, 제출과 결과 확인은 useReserveSubmit.js에 있다.

const route = useRoute();
const popupId = computed(() => String(route.params.popupId));

usePopupHeader(popupId);

const flow = useReserveFlow(popupId);
const {
  phase,
  popup,
  timeSlots,
  maxCompanions,
  soldOut,
  remainingMs,
  totalMs,
  expired,
  notice,
} = flow;

const {
  sending,
  notice: submitNotice,
  message,
  justClosed,
  submit,
} = useReserveSubmit(popupId, flow);

/** 로고를 눌러 나갈 때 물을 내용. 고르는 중과 보내는 중이 다르다 */
const LEAVE_WHILE_CHOOSING = Object.freeze({
  description: '예약 시간은 계속 흘러요. 시간이 끝나면 다시 줄을 서야 해요.',
  stayText: '계속 예약하기',
});
const LEAVE_WHILE_SENDING = Object.freeze({
  description: '예약을 보내고 있어요. 결과는 마이페이지에서 확인할 수 있어요.',
  stayText: '계속 기다리기',
});

// 확인 중, 매진, 만료면 묻지 않는다. 만료되면 확인 창이 닫히고 만료 창만 남는다
useLeaveQuestion(() => {
  if (sending.value) return LEAVE_WHILE_SENDING;
  return phase.value === 'choosing' && !expired.value ? LEAVE_WHILE_CHOOSING : null;
});

const selectedSlotId = ref('');

const selectedSlot = computed(() => {
  return timeSlots.value.find((timeSlot) => timeSlot.slotId === selectedSlotId.value) ?? null;
});

// 다시 받은 목록에서 고른 시간대가 마감됐으면 고르지 않은 상태로 둔다 (보내는 중에는 그대로)
watch(timeSlots, () => {
  if (sending.value || !selectedSlotId.value) return;
  if (selectedSlot.value?.status !== 'AVAILABLE') selectedSlotId.value = '';
});

const visitText = computed(() => {
  if (!selectedSlot.value) return '';
  return formatVisit(selectedSlot.value.startsAt, selectedSlot.value.endsAt);
});

const locked = computed(() => sending.value || expired.value || soldOut.value);

const select = (slotId) => {
  selectedSlotId.value = slotId;
};

/** 이 끝이면 고른 시간대를 지운다. 다른 시간대를 고르게 하거나(마감, 처리 못 함) 고를 수 없다(매진) */
const CLEAR_SELECTION = ['slot-sold-out', 'popup-sold-out', 'failed'];

// 누르는 순간 잠근다
const reserveSelected = async () => {
  const outcome = await submit(selectedSlotId.value);
  if (CLEAR_SELECTION.includes(outcome)) selectedSlotId.value = '';
};

/** 시안 ReserveJustClosed */
const JUST_CLOSED_NOTICE = Object.freeze({
  tone: 'error',
  title: '방금 마감된 시간대예요',
  description: '남은 자리를 다시 불러왔어요. 다른 시간대를 골라 주세요.',
});

const showsSlots = computed(() => phase.value === 'choosing' || phase.value === 'sold-out');

/**
 * 화면 아래에 떠 있는 안내 (06-open-questions F-81). 끼어들어 시간대와 예약하기 버튼을 밀지 않게
 * 맨 위 띠와 요약 카드 안의 띠를 모두 여기로 모았다. 연결 안내, 방금 마감, 예약 진행 안내 또는 실패 문구 순서
 */
const floatingNotices = computed(() => [
  notice.value && { id: 'connection', ...notice.value },
  justClosed.value && phase.value === 'choosing' && { id: 'just-closed', ...JUST_CLOSED_NOTICE },
  submitNotice.value && { id: 'submit', ...submitNotice.value },
  !submitNotice.value && message.value && { id: 'failed', tone: 'error', title: message.value },
].filter(Boolean));
</script>

<template>
  <div
    class="flex flex-col gap-7"
    :inert="expired || undefined"
  >
    <BookingSteps
      v-if="phase === 'choosing'"
      :step="3"
    />

    <ReserveCountdown
      v-if="phase === 'choosing'"
      :remaining-ms="remainingMs"
      :total-ms="totalMs"
    />

    <Card v-if="phase === 'sold-out'">
      <CardHeader class="items-center">
        <CardTitle class="text-[28px] font-extrabold tracking-tight">
          <h2>매진됐어요</h2>
        </CardTitle>
        <CardDescription class="text-[15px]">
          모든 시간대가 마감돼 예약할 수 없어요.
        </CardDescription>
        <CardAction class="self-center max-sm:col-start-1 max-sm:row-span-1 max-sm:row-start-3">
          <ButtonLink :to="{ name: 'popup-list' }">
            팝업 목록으로
          </ButtonLink>
        </CardAction>
      </CardHeader>
    </Card>

    <div
      v-if="showsSlots"
      class="flex flex-wrap items-start gap-8"
    >
      <div class="flex min-w-0 flex-[999_1_520px] flex-col gap-5">
        <h1
          v-if="phase === 'choosing' || timeSlots.length > 0"
          class="text-[30px] leading-tight font-extrabold tracking-tight"
        >
          {{ soldOut ? '방문 시간대' : '방문 시간대를 골라 주세요' }}
        </h1>
        <ReserveSlotPicker
          v-if="timeSlots.length > 0"
          :time-slots="timeSlots"
          :selected-slot-id="selectedSlotId"
          :locked="locked"
          :all-closed="soldOut"
          @select="select"
        />
      </div>

      <ReserveSummary
        class="min-w-0 flex-[1_1_320px]"
        :name="popup?.name ?? ''"
        :location="popup?.location ?? ''"
        :visit-text="visitText"
        :max-companions="maxCompanions"
        :busy="sending"
        :disabled="!selectedSlot || locked"
        @reserve="reserveSelected"
      />
    </div>

    <FloatingNotices :notices="floatingNotices" />
  </div>

  <ReserveExpiredDialog
    v-if="expired"
    :popup-id="popupId"
  />
</template>
