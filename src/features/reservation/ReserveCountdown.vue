<script setup>
import { computed } from 'vue';
import { RESERVE_LIMIT_SEC, RESERVE_WARN_SEC } from '@/shared/config.js';
import { formatMinutesSeconds } from '@/shared/time/kst.js';
import ProgressBar from '@/shared/ui/ProgressBar.vue';

// 남은 예약 시간 상자 (FN-09, 시안 Reserve, ReserveLastMinute, ReserveExpired).
// 서버가 준 종료 시각으로 부모가 다시 계산한 값을 받는다. 시작 응답 전이면 5분에 멈춰 둔다.
// 1초마다 바뀌는 숫자에는 aria-live를 붙이지 않는다. 안내 문장만 바뀔 때 알린다 (05-design 6절).
const props = defineProps({
  /** 남은 시간(밀리초). 아직 시작 전이면 null */
  remainingMs: {
    type: Number,
    default: null,
  },
  /** 막대의 기준(밀리초). 서버가 준 시작과 종료의 차이 */
  totalMs: {
    type: Number,
    required: true,
  },
});

const LIMIT_MINUTES = RESERVE_LIMIT_SEC / 60;
const WARN_MINUTES = RESERVE_WARN_SEC / 60;

const shownMs = computed(() => props.remainingMs ?? RESERVE_LIMIT_SEC * 1000);

/** normal / warning(1분 이하) / ended(0초) */
const state = computed(() => {
  if (props.remainingMs === null) return 'normal';
  if (props.remainingMs <= 0) return 'ended';
  return props.remainingMs <= RESERVE_WARN_SEC * 1000 ? 'warning' : 'normal';
});

const MESSAGES = {
  normal: `${LIMIT_MINUTES}분 안에 예약을 끝내 주세요. 시간이 끝나면 다시 줄을 서야 해요.`,
  warning: `${WARN_MINUTES}분도 남지 않았어요. 시간이 끝나면 다시 줄을 서야 해요.`,
  ended: '예약 시간이 끝났어요.',
};

const urgent = computed(() => state.value !== 'normal');
const progress = computed(() => (shownMs.value / props.totalMs) * 100);
</script>

<template>
  <section
    aria-label="예약 제한 시간"
    class="flex flex-col gap-3.5 rounded-card border px-6 py-5"
    :class="urgent ? 'border-danger-soft-border bg-danger-soft' : 'border-border bg-surface-sub'"
  >
    <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div class="flex items-baseline gap-3">
        <span
          class="text-[15px] font-semibold"
          :class="urgent ? 'text-danger-text' : 'text-text-sub'"
        >남은 예약 시간</span>
        <span
          class="text-[40px] leading-none font-extrabold tracking-[-0.03em] nums"
          :class="urgent ? 'text-danger-text' : 'text-text'"
        >{{ formatMinutesSeconds(shownMs) }}</span>
      </div>
      <p
        role="status"
        class="text-sm"
        :class="urgent ? 'font-semibold text-danger-text' : 'text-text-sub'"
      >
        {{ MESSAGES[state] }}
      </p>
    </div>
    <ProgressBar
      :value="progress"
      label="남은 예약 시간"
      :tone="urgent ? 'danger' : 'countdown'"
    />
  </section>
</template>
