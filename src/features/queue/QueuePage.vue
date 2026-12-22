<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { ENTRY_GRACE_SEC, QUEUE_POLL_MS } from '@/shared/config.js';
import { formatClock } from '@/shared/time/kst.js';
import AppIcon from '@/shared/ui/AppIcon.vue';
import BaseButton from '@/shared/ui/BaseButton.vue';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import FloatingNotices from '@/shared/ui/FloatingNotices.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import ProgressBar from '@/shared/ui/ProgressBar.vue';
import StatCard from '@/shared/ui/StatCard.vue';
import { useLeaveQuestion, usePopupHeader } from '@/shared/ui/headerContext.js';
import { formatNumber, numbersAhead, progressPercent } from './queueFormat.js';
import { useJoinQueue } from './useJoinQueue.js';
import { useQueueFlow } from './useQueueFlow.js';

// FN-06 대기 현황, FN-07 입장 (docs/02-screens.md). 시안 QueueWaiting, QueueEntering, QueuePassed,
// QueueUnstable. 흐름은 useQueueFlow.js에 있다. 다른 기능 폴더를 불러오지 않는다 (개선 후보 P1).

const route = useRoute();
const popupId = computed(() => String(route.params.popupId));

usePopupHeader(popupId);

const {
  phase,
  ticket,
  queueStatus,
  startNumber,
  notice,
  reconnecting,
} = useQueueFlow(popupId);

const {
  joining,
  notice: joinNotice,
  message: joinMessage,
  join,
  release,
} = useJoinQueue(popupId);

/**
 * 처음 내 상태(API-06)를 받기 전에 실패가 이어질 때의 안내. 아직 번호를 모르므로 "내 번호는 그대로예요"를
 * 쓰지 않는다. 문구는 시안 QueueUnstable의 "다시 연결하고 있어요"와 LoginBusy의 설명에서 왔다
 */
const CHECKING_NOTICE = Object.freeze({
  tone: 'warning',
  title: '다시 연결하고 있어요',
  description: '화면을 그대로 두세요.',
});

const POLL_SECONDS = QUEUE_POLL_MS / 1000;
const GRACE_MINUTES = ENTRY_GRACE_SEC / 60;

/** 로고를 눌러 나갈 때 물을 내용. 번호가 지나갔거나 확인 중이면 묻지 않는다 */
const LEAVE_QUESTION = Object.freeze({
  description: `번호표는 그대로 있어요. 차례가 오면 ${GRACE_MINUTES}분 안에 돌아와 주세요.`,
  stayText: '계속 기다리기',
});

useLeaveQuestion(() => {
  return phase.value === 'waiting' || phase.value === 'entering' ? LEAVE_QUESTION : null;
});

/** 연결 안내. 30초가 넘었거나 오프라인이면 FN-11 안내, 처음 확인이 실패하는 중이면 다시 연결 안내 */
const connectionNotice = computed(() => {
  if (phase.value === 'leaving') return null;
  if (notice.value) return notice.value;
  return phase.value === 'checking' && reconnecting.value ? CHECKING_NOTICE : null;
});

/**
 * 화면 아래에 떠 있는 안내 (06-open-questions F-81). 끼어들어 번호와 "다시 줄 서기" 버튼을 밀지 않게
 * 맨 위 띠와, 번호가 지나간 화면의 다시 줄 서기 안내·실패 문구를 여기로 모았다
 */
const floatingNotices = computed(() => {
  const passed = phase.value === 'passed';
  return [
    connectionNotice.value && { id: 'connection', ...connectionNotice.value },
    passed && joinNotice.value && { id: 'join', ...joinNotice.value },
    passed && !joinNotice.value && joinMessage.value
      && { id: 'join-failed', tone: 'error', title: joinMessage.value },
  ].filter(Boolean);
});

const isEntering = computed(() => phase.value === 'entering');
const current = computed(() => queueStatus.value?.currentEntryNumber ?? null);

const myNumberText = computed(() => (ticket.value ? formatNumber(ticket.value.number) : ''));
const currentText = computed(() => (current.value === null ? '–' : formatNumber(current.value)));
const aheadText = computed(() => {
  if (current.value === null || !ticket.value) return '–';
  return formatNumber(numbersAhead(ticket.value.number, current.value));
});

const progress = computed(() => {
  if (isEntering.value) return 100;
  if (current.value === null || !ticket.value) return 0;
  return progressPercent(startNumber.value, current.value, ticket.value.number);
});

/** "마지막 갱신 14:03:22 · 2초마다 새로 확인해요", 실패하는 동안은 "· 다시 연결하고 있어요" */
const updatedLine = computed(() => {
  const status = reconnecting.value ? '다시 연결하고 있어요' : `${POLL_SECONDS}초마다 새로 확인해요`;
  const observedAt = queueStatus.value?.observedAt;
  return observedAt ? `마지막 갱신 ${formatClock(observedAt)} · ${status}` : status;
});

// 다시 줄 서기: 이전 번호표를 requeueFromTicketId로 보낸다 (A-8). 받은 내 상태로 화면이 바뀐다
const requeue = async () => {
  if (!ticket.value) return;
  await join({ requeueFromTicketId: ticket.value.ticketId });
  release();
};

const GRID_CLASS = 'grid w-full grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-4';
</script>

<template>
  <div class="mx-auto flex w-full max-w-[720px] flex-col gap-7 pt-2">
    <div
      v-if="phase === 'waiting' || phase === 'entering'"
      class="flex flex-col items-center gap-7 text-center"
    >
      <div class="flex flex-col items-center gap-3">
        <p
          class="text-[15px] font-semibold"
          :class="isEntering ? 'text-primary-text' : 'text-text-muted'"
        >
          {{ isEntering ? '내 차례예요' : '내 번호' }}
        </p>
        <p
          class="text-[clamp(64px,18vw,112px)] leading-none font-extrabold tracking-[-0.04em] nums"
          :class="isEntering ? 'text-primary' : 'text-text'"
        >
          {{ myNumberText }}
        </p>
      </div>
      <ProgressBar
        :value="progress"
        label="내 차례까지 진행"
      />

      <template v-if="phase === 'waiting'">
        <div :class="GRID_CLASS">
          <StatCard
            label="현재 입장 번호"
            :value="currentText"
          />
          <StatCard
            label="내 차례까지"
            :value="aheadText"
            unit="번"
          />
        </div>
        <p
          class="text-sm nums"
          :class="reconnecting ? 'font-semibold text-warning-text' : 'text-text-muted'"
        >
          {{ updatedLine }}
        </p>
        <NoticeBand
          class="w-full text-left"
          title="화면을 닫아도 번호는 유지돼요"
          :description="`차례가 오면 ${GRACE_MINUTES}분 안에 돌아와 주세요.`"
        />
      </template>

      <div
        v-else
        role="status"
        class="flex flex-col items-center gap-2.5"
      >
        <p class="flex items-center gap-2.5 text-2xl font-bold tracking-[-0.01em]">
          <span class="flex text-primary">
            <AppIcon
              name="spinner"
              :size="24"
            />
          </span>
          <span>입장하고 있어요</span>
        </p>
        <p class="text-[15px] text-text-sub">
          차례는 그대로예요. 곧 예약 화면으로 넘어가요.
        </p>
      </div>
    </div>

    <div
      v-else-if="phase === 'passed'"
      class="flex flex-col items-center gap-7 text-center"
    >
      <span class="flex size-16 items-center justify-center rounded-full bg-track text-text-sub">
        <AppIcon
          name="clock"
          :size="30"
        />
      </span>
      <div class="flex flex-col items-center gap-2.5">
        <h1 class="text-[32px] leading-[1.25] font-bold tracking-[-0.02em]">
          이미 지나간 번호예요
        </h1>
        <p class="max-w-[440px] text-text-sub">
          차례가 온 뒤 {{ GRACE_MINUTES }}분 안에 입장하지 않았어요. 다시 줄을 서면 새 번호를 받아요.
        </p>
      </div>
      <div :class="GRID_CLASS">
        <StatCard
          label="지나간 내 번호"
          :value="myNumberText"
          struck
        />
        <StatCard
          label="현재 입장 번호"
          :value="currentText"
        />
      </div>
      <div class="flex flex-wrap justify-center gap-2.5">
        <BaseButton
          icon="ticket"
          :busy="joining"
          busy-text="번호표 발급 중"
          @click="requeue"
        >
          다시 줄 서기
        </BaseButton>
        <ButtonLink
          :to="{ name: 'popup-detail', params: { popupId } }"
          variant="secondary"
        >
          팝업 상세로
        </ButtonLink>
      </div>
    </div>

    <FloatingNotices :notices="floatingNotices" />
  </div>
</template>
