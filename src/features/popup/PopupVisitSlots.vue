<script setup>
import { computed, ref, watch } from 'vue';
import { Badge } from '@/shared/shadcn/badge/index.js';
import { ToggleGroup, ToggleGroupItem } from '@/shared/shadcn/toggle-group/index.js';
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

// 고른 날짜를 다시 누르면 ToggleGroup이 빈 값을 준다. 늘 하루는 골라져 있게 무시한다
const selectDate = (date) => {
  if (date) selectedDate.value = date;
};
</script>

<template>
  <section class="flex flex-col gap-3.5">
    <h2 class="text-xl font-bold tracking-tight">
      방문 시간대
    </h2>
    <ToggleGroup
      type="single"
      variant="outline"
      :spacing="2"
      :model-value="selectedDate"
      aria-label="방문 날짜"
      class="w-full flex-wrap nums"
      @update:model-value="selectDate"
    >
      <ToggleGroupItem
        v-for="date in dates"
        :key="date"
        :value="date"
        class="h-11 border-border bg-card px-4 text-[15px] font-semibold shadow-none
          hover:border-input hover:bg-card data-[state=on]:border-primary
          data-[state=on]:bg-info-soft data-[state=on]:text-link
          data-[state=on]:hover:bg-info-soft data-[state=on]:hover:text-link"
      >
        {{ formatMonthDay(date) }}
      </ToggleGroupItem>
    </ToggleGroup>
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(min(150px,100%),1fr))] gap-2 nums">
      <li
        v-for="timeSlot in selectedSlots"
        :key="timeSlot.slotId"
      >
        <Badge
          variant="outline"
          class="h-10 w-full rounded-md border-input/60 text-sm font-semibold"
        >
          {{ formatTimeRange(timeSlot.startsAt, timeSlot.endsAt) }}
        </Badge>
      </li>
    </ul>
    <p class="text-sm text-muted-foreground">
      남은 자리는 예약 화면에서 볼 수 있어요.
    </p>
  </section>
</template>
