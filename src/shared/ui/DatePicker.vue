<script setup>
import { computed, ref } from 'vue';
import { parseDate } from '@internationalized/date';
import { CalendarIcon } from '@lucide/vue';
import { ConfigProvider } from 'reka-ui';
import { Button } from '@/shared/shadcn/button/index.js';
import { Calendar } from '@/shared/shadcn/calendar/index.js';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/shadcn/popover/index.js';
import { formatMonthDay, kstDate } from '@/shared/time/kst.js';
import { serverClock } from '@/shared/time/serverClock.js';

// 날짜 하나를 달력에서 고르는 버튼 (shadcn 실험, docs/plans/2026-12-22-shadcn-trial.md).
// 밖으로는 지금까지와 같은 '2026-12-26' 문자열만 주고받는다. 달력의 날짜 객체는 여기서 끝난다.
// min·max는 달력에서 고를 수 없게 할 뿐이고 최종 검사는 부모가 한다. 오늘은 서버 시각의 한국 날짜다.
/** Reka UI가 스스로 붙이는 영어 이름을 바꾼다 */
const TRANSLATIONS = { calendarPrev: '이전 달', calendarNext: '다음 달' };
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const model = defineModel({
  type: String,
  required: true,
});

const props = defineProps({
  id: {
    type: String,
    required: true,
  },
  /** 이 칸의 이름이 적힌 요소의 id */
  labelledby: {
    type: String,
    required: true,
  },
  /** 달력의 이름. 예: "생년월일" */
  label: {
    type: String,
    required: true,
  },
  describedby: {
    type: String,
    default: undefined,
  },
  invalid: {
    type: Boolean,
    default: false,
  },
  /** 고를 수 있는 가장 이른 날. 예: 2026-12-18 */
  min: {
    type: String,
    default: '',
  },
  /** 고를 수 있는 가장 늦은 날 */
  max: {
    type: String,
    default: '',
  },
});

const toDate = (text) => {
  if (!DATE_PATTERN.test(text)) return undefined;
  try {
    return parseDate(text);
  } catch {
    return undefined;
  }
};

const open = ref(false);
const selected = computed(() => toDate(model.value));
const minValue = computed(() => toDate(props.min));
const maxValue = computed(() => toDate(props.max));

/** 열었을 때 처음 보여줄 달. 고른 날, 없으면 고를 수 있는 범위 안에서 오늘과 가장 가까운 날 */
const firstShown = computed(() => {
  if (selected.value) return selected.value;
  const today = toDate(kstDate(serverClock.now()));
  if (minValue.value && today.compare(minValue.value) < 0) return minValue.value;
  if (maxValue.value && today.compare(maxValue.value) > 0) return maxValue.value;
  return today;
});

const text = computed(() => {
  if (!selected.value) return '날짜를 골라 주세요';
  return `${selected.value.year}.${formatMonthDay(selected.value.toString())}`;
});

const pick = (value) => {
  model.value = value ? value.toString() : '';
  open.value = false;
};
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        :id="id"
        type="button"
        variant="outline"
        :aria-labelledby="`${labelledby} ${id}-value`"
        :aria-describedby="describedby"
        :aria-invalid="invalid ? 'true' : undefined"
        class="h-11 w-full min-w-0 justify-between border-input px-3 font-normal nums"
        :class="{ 'text-muted-foreground': !selected }"
      >
        <span
          :id="`${id}-value`"
          class="truncate"
        >{{ text }}</span>
        <CalendarIcon class="text-muted-foreground" />
      </Button>
    </PopoverTrigger>
    <PopoverContent
      align="start"
      class="w-auto p-0"
      :aria-label="label"
    >
      <ConfigProvider
        locale="ko-KR"
        :translations="TRANSLATIONS"
      >
        <Calendar
          :model-value="selected"
          :default-placeholder="firstShown"
          :min-value="minValue"
          :max-value="maxValue"
          :calendar-label="label"
          layout="month-and-year"
          locale="ko-KR"
          initial-focus
          prevent-deselect
          @update:model-value="pick"
        />
      </ConfigProvider>
    </PopoverContent>
  </Popover>
</template>
