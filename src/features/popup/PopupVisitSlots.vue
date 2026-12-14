<script setup>
import { computed, ref, watch } from 'vue';
import { formatMonthDay, formatTimeRange, kstDateOf } from '@/shared/time/kst.js';

// 팝업 상세의 방문 시간대 (시안 PopupDetail). 한국 날짜로 묶어 날짜 버튼으로 고르게 한다.
// 남은 자리는 보여주지 않는다 (FN-04. 예약 화면에서만).
const props = defineProps({
  /** API-04의 timeSlots (endpoints.js TimeSlot[]) */
  timeSlots: {
    type: Array,
    required: true,
  },
});

/** 한국 날짜 → 그날의 시간대. 시작 시각 순서 */
const slotsByDate = computed(() => [...props.timeSlots]
  .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  .reduce((groups, timeSlot) => {
    const date = kstDateOf(timeSlot.startsAt);
    return { ...groups, [date]: [...(groups[date] ?? []), timeSlot] };
  }, {}));

const dates = computed(() => Object.keys(slotsByDate.value).sort());
const selectedDate = ref(null);

// 다른 팝업으로 바뀌어 고른 날짜가 없어지면 첫 날짜를 고른다
watch(dates, (next) => {
  if (!next.includes(selectedDate.value)) selectedDate.value = next[0] ?? null;
}, { immediate: true });

const selectedSlots = computed(() => slotsByDate.value[selectedDate.value] ?? []);

const selectDate = (date) => {
  selectedDate.value = date;
};

const DATE_BUTTON_CLASS = {
  selected: 'border-text bg-text text-white',
  idle: 'border-border bg-surface text-text',
};
</script>

<template>
  <section class="flex flex-col gap-3.5">
    <h2 class="text-xl leading-[1.35] font-bold tracking-[-0.01em]">
      방문 시간대
    </h2>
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
        class="h-11 cursor-pointer rounded-button border px-3.5 text-[15px] font-semibold
          focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-text"
        :class="date === selectedDate ? DATE_BUTTON_CLASS.selected : DATE_BUTTON_CLASS.idle"
        @click="selectDate(date)"
      >
        {{ formatMonthDay(date) }}
      </button>
    </div>
    <ul class="grid grid-cols-[repeat(auto-fit,minmax(min(180px,100%),1fr))] gap-2 nums">
      <li
        v-for="timeSlot in selectedSlots"
        :key="timeSlot.slotId"
        class="flex h-10 items-center justify-center rounded-lg border border-border text-[15px]
          text-text-sub"
      >
        {{ formatTimeRange(timeSlot.startsAt, timeSlot.endsAt) }}
      </li>
    </ul>
    <p class="text-sm text-text-muted">
      남은 자리는 예약 화면에서 볼 수 있어요.
    </p>
  </section>
</template>
