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

// 고르면 옅은 파랑 바탕에 파란 테두리. 다시 눌러도 풀리지 않는다
const TILE_CLASS = 'rounded-lg border bg-card outline-none hover:not-disabled:border-input'
  + ' focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-primary'
  + ' aria-pressed:bg-info-soft aria-pressed:text-link aria-pressed:ring-1 aria-pressed:ring-primary'
  + ' disabled:cursor-not-allowed';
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
        class="flex h-17 w-23 flex-col items-center justify-center gap-0.5 font-medium"
        :class="TILE_CLASS"
        @click="selectDate(date)"
      >
        <span class="text-xl leading-tight font-extrabold tracking-tight">{{ formatDateButton(date).label }}</span>
        <span class="text-[13px]">{{ formatDateButton(date).weekday }}</span>
      </button>
    </div>

    <div
      role="group"
      aria-label="방문 시간대"
      class="grid grid-cols-[repeat(auto-fill,minmax(min(190px,100%),1fr))] gap-3 nums"
    >
      <button
        v-for="timeSlot in shownSlots"
        :key="timeSlot.slotId"
        type="button"
        :aria-pressed="timeSlot.selected"
        :disabled="timeSlot.closed || locked"
        class="flex min-h-22 flex-col items-start justify-center gap-1 px-5 py-4 text-left"
        :class="[TILE_CLASS, {
          'bg-card/45 text-muted-foreground': timeSlot.closed,
          'disabled:opacity-50': !timeSlot.closed && !timeSlot.selected,
        }]"
        @click="select(timeSlot)"
      >
        <span class="flex w-full items-center justify-between gap-2 text-[19px] font-extrabold tracking-tight">
          <span :class="{ 'line-through': timeSlot.closed }">{{ timeSlot.time }}</span>
          <AppIcon
            v-if="timeSlot.selected && !timeSlot.closed"
            name="check"
            :size="20"
          />
        </span>
        <span
          v-if="timeSlot.closed"
          class="text-sm font-semibold"
        >마감</span>
        <span
          v-else
          class="text-sm font-medium"
          :class="{
            'text-destructive': timeSlot.low && !timeSlot.selected,
            'text-muted-foreground': !timeSlot.low && !timeSlot.selected,
          }"
        >남은 자리 {{ timeSlot.remainingCapacity }}</span>
      </button>
    </div>

    <p class="text-sm text-muted-foreground">
      남은 자리는 예약 버튼을 누른 순간 줄어요. 고르는 동안에는 자리를 잡아 두지 않아요.
    </p>
  </div>
</template>
