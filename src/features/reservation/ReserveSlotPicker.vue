<script setup>
import { computed, ref, watch } from 'vue';
import { LOW_SEATS } from '@/shared/config.js';
import { formatDateButton, formatTimeRange, kstDateOf } from '@/shared/time/kst.js';
import AppIcon from '@/shared/ui/AppIcon.vue';

// 날짜와 시간대 고르기 (FN-08, 시안 Reserve, ReserveJustClosed, ReserveSoldOut).
// 마감된 시간대는 고를 수 없게 하고 글자("마감")로도 알린다 (05-design 6절).
// 남은 자리는 고르는 동안 잡아 두지 않는다. 최종 확인은 예약(API-12)이다.
const props = defineProps({
  /** API-11의 timeSlots (endpoints.js TimeSlot[]). 시작 시각 오름차순 */
  timeSlots: {
    type: Array,
    required: true,
  },
  /** 고른 시간대. 없으면 빈 글자 */
  selectedSlotId: {
    type: String,
    default: '',
  },
  /** 예약하는 중이거나 시간이 끝나 고를 수 없다 */
  locked: {
    type: Boolean,
    default: false,
  },
  /** 매진. 모든 시간대를 마감으로 보여준다 */
  allClosed: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['select']);

/** 한국 날짜 → 그날의 시간대 */
const slotsByDate = computed(() => props.timeSlots.reduce((groups, timeSlot) => {
  const date = kstDateOf(timeSlot.startsAt);
  return { ...groups, [date]: [...(groups[date] ?? []), timeSlot] };
}, {}));

const dates = computed(() => Object.keys(slotsByDate.value).sort());
const selectedDate = ref(null);

// 목록이 바뀌어 고른 날짜가 없어지면 첫 날짜를 고른다
watch(dates, (next) => {
  if (!next.includes(selectedDate.value)) selectedDate.value = next[0] ?? null;
}, { immediate: true });

const closed = (timeSlot) => props.allClosed || timeSlot.status !== 'AVAILABLE';

const shownSlots = computed(() => (slotsByDate.value[selectedDate.value] ?? []).map((timeSlot) => ({
  ...timeSlot,
  time: formatTimeRange(timeSlot.startsAt, timeSlot.endsAt),
  closed: closed(timeSlot),
  selected: timeSlot.slotId === props.selectedSlotId,
  low: timeSlot.remainingCapacity <= LOW_SEATS,
})));

const selectDate = (date) => {
  selectedDate.value = date;
};

const select = (timeSlot) => {
  if (props.locked || timeSlot.closed) return;
  emit('select', timeSlot.slotId);
};

const FOCUS_CLASS = 'focus-visible:outline-2 focus-visible:outline-offset-2 '
  + 'focus-visible:outline-primary-text';

const DATE_CLASS = {
  selected: 'border-text bg-text text-white',
  idle: 'border-border bg-surface text-text',
};

const SLOT_CLASS = {
  closed: 'cursor-not-allowed border border-border bg-surface-sub text-text-muted',
  // 테두리가 2px라 안쪽 여백을 1px씩 줄여 크기를 맞춘다 (시안 ReserveLastMinute)
  selected: 'border-2 border-primary bg-primary-soft px-[15px] py-[13px] text-text',
  idle: 'border border-border-strong bg-surface text-text',
};

const slotClass = (timeSlot) => {
  if (timeSlot.closed) return SLOT_CLASS.closed;
  if (timeSlot.selected) return SLOT_CLASS.selected;
  return [SLOT_CLASS.idle, props.locked ? '' : 'cursor-pointer'];
};
</script>

<template>
  <div class="flex flex-col gap-5">
    <div
      role="group"
      aria-label="방문 날짜"
      class="flex flex-wrap gap-2 nums"
    >
      <button
        v-for="date in dates"
        :key="date"
        type="button"
        :aria-pressed="date === selectedDate"
        class="flex h-[60px] w-[84px] cursor-pointer flex-col items-center justify-center gap-0.5
          rounded-item border"
        :class="[date === selectedDate ? DATE_CLASS.selected : DATE_CLASS.idle, FOCUS_CLASS]"
        @click="selectDate(date)"
      >
        <span class="text-base font-bold">{{ formatDateButton(date).label }}</span>
        <span class="text-[13px]">{{ formatDateButton(date).weekday }}</span>
      </button>
    </div>

    <div class="grid grid-cols-[repeat(auto-fill,minmax(min(190px,100%),1fr))] gap-3 nums">
      <button
        v-for="timeSlot in shownSlots"
        :key="timeSlot.slotId"
        type="button"
        :disabled="timeSlot.closed || locked"
        :aria-pressed="timeSlot.selected"
        class="flex min-h-[76px] flex-col items-start gap-1 rounded-item px-4 py-3.5 text-left"
        :class="[slotClass(timeSlot), FOCUS_CLASS]"
        @click="select(timeSlot)"
      >
        <span class="flex w-full items-center justify-between gap-2 text-[17px] font-bold">
          <span :class="{ 'line-through': timeSlot.closed }">{{ timeSlot.time }}</span>
          <span
            v-if="timeSlot.selected && !timeSlot.closed"
            class="flex text-primary"
          >
            <AppIcon
              name="check"
              :size="18"
            />
          </span>
        </span>
        <span
          v-if="timeSlot.closed"
          class="text-sm font-semibold text-text-muted"
        >마감</span>
        <span
          v-else
          class="text-sm font-medium"
          :class="timeSlot.low ? 'text-danger-text' : 'text-text-sub'"
        >남은 자리 {{ timeSlot.remainingCapacity }}</span>
      </button>
    </div>

    <p class="text-sm text-text-muted">
      남은 자리는 예약 버튼을 누른 순간 줄어요. 고르는 동안에는 자리를 잡아 두지 않아요.
    </p>
  </div>
</template>
