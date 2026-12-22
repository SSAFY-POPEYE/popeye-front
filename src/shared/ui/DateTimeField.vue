<script setup>
import { computed } from 'vue';
import FieldError from './FieldError.vue';
import { openPicker } from './openPicker.js';

// 날짜 칸 + 시각 칸 (test-feedback T-06, 06-open-questions F-83). 브라우저 기본 입력(date, time)을 쓴다.
// 값은 문자열 하나 "2026-12-26 10:00"(날짜와 시각을 공백 하나로 이음)이다. 한쪽만 채우면 "2026-12-26 "처럼
// 남고, 둘 다 비우면 ''이다. 검사는 부모가 hostPopupForm.js의 parseDateTime으로 한다.
// 라벨·도움말·오류는 TextField와 같은 모양이고, 오류가 있으면 두 칸을 모두 빨갛게 한다.
const model = defineModel({
  type: String,
  required: true,
});

const props = defineProps({
  /** 날짜 칸의 id. 시각 칸은 `${id}-time`. 첫 틀린 칸으로 초점을 옮길 때 날짜 칸으로 간다 */
  id: {
    type: String,
    required: true,
  },
  label: {
    type: String,
    required: true,
  },
  /** 칸 아래의 회색 도움말 */
  hint: {
    type: String,
    default: '',
  },
  /** 칸 아래의 오류 문구 */
  error: {
    type: String,
    default: '',
  },
  /** 날짜 칸에서 고를 수 있는 가장 이른 날. 예: 2026-12-18 */
  minDate: {
    type: String,
    default: '',
  },
  /** 날짜 칸에서 고를 수 있는 가장 늦은 날 */
  maxDate: {
    type: String,
    default: '',
  },
});

const parts = computed(() => {
  const [date = '', time = ''] = model.value.split(' ');
  return { date, time };
});

const update = (part, value) => {
  const next = { ...parts.value, [part]: value };
  model.value = next.date || next.time ? `${next.date} ${next.time}` : '';
};

const labelId = computed(() => `${props.id}-label`);
const errorId = computed(() => `${props.id}-error`);
const hintId = computed(() => `${props.id}-hint`);

const describedBy = computed(() => {
  if (props.error) return errorId.value;
  if (props.hint) return hintId.value;
  return undefined;
});

const INPUT_CLASS = [
  'h-12 w-full min-w-0 rounded-button border bg-surface px-3.5 text-base text-text',
  'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-primary-text',
];
</script>

<template>
  <div
    role="group"
    :aria-labelledby="labelId"
    class="flex min-w-0 flex-col gap-1.5"
  >
    <p
      :id="labelId"
      class="text-sm font-semibold"
    >
      {{ label }}
    </p>
    <!-- 좁으면 위아래로 쌓는다. 브라우저가 그리는 "오전 10:00"과 달력 단추가 잘리지 않게 -->
    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(160px,100%),1fr))] gap-2">
      <input
        :id="id"
        :value="parts.date"
        type="date"
        :min="minDate || undefined"
        :max="maxDate || undefined"
        :aria-label="`${label} 날짜`"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
        :class="[INPUT_CLASS, error ? 'border-danger-border' : 'border-border-strong']"
        @input="update('date', $event.target.value)"
        @click="openPicker"
      >
      <input
        :id="`${id}-time`"
        :value="parts.time"
        type="time"
        :aria-label="`${label} 시각`"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
        :class="[INPUT_CLASS, error ? 'border-danger-border' : 'border-border-strong']"
        @input="update('time', $event.target.value)"
        @click="openPicker"
      >
    </div>
    <FieldError
      v-if="error"
      :id="errorId"
      :message="error"
    />
    <p
      v-else-if="hint"
      :id="hintId"
      class="text-[13px] text-text-muted"
    >
      {{ hint }}
    </p>
  </div>
</template>
