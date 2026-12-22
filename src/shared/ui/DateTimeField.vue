<script setup>
import { computed } from 'vue';
import { Field, FieldDescription, FieldTitle } from '@/shared/shadcn/field/index.js';
import { Input } from '@/shared/shadcn/input/index.js';
import DatePicker from './DatePicker.vue';
import FieldError from './FieldError.vue';
import { openPicker } from './openPicker.js';

// 날짜 고르기(DatePicker) + 시각 칸(브라우저 기본 입력 time).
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
</script>

<template>
  <Field
    :aria-labelledby="labelId"
    class="min-w-0 gap-2"
    :data-invalid="error ? 'true' : undefined"
  >
    <FieldTitle
      :id="labelId"
      class="leading-snug font-semibold text-foreground"
    >
      {{ label }}
    </FieldTitle>
    <!-- 좁으면 위아래로 쌓는다. 브라우저가 그리는 "오전 10:00"과 단추가 잘리지 않게 -->
    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(160px,100%),1fr))] gap-2">
      <DatePicker
        :id="id"
        :model-value="parts.date"
        :label="`${label} 날짜`"
        :labelledby="labelId"
        :describedby="describedBy"
        :invalid="Boolean(error)"
        :min="minDate"
        :max="maxDate"
        @update:model-value="update('date', $event)"
      />
      <Input
        :id="`${id}-time`"
        :model-value="parts.time"
        type="time"
        :aria-label="`${label} 시각`"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
        class="h-11 px-3 text-foreground nums"
        @update:model-value="update('time', $event)"
        @click="openPicker"
      />
    </div>
    <FieldError
      v-if="error"
      :id="errorId"
      :message="error"
    />
    <FieldDescription
      v-else-if="hint"
      :id="hintId"
      class="mt-0! text-[13px]"
    >
      {{ hint }}
    </FieldDescription>
  </Field>
</template>
