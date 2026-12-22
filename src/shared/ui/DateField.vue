<script setup>
import { computed } from 'vue';
import { Field, FieldDescription, FieldLabel } from '@/shared/shadcn/field/index.js';
import DatePicker from './DatePicker.vue';
import FieldError from './FieldError.vue';

// 라벨, 날짜 고르기(DatePicker), 도움말, 오류. TextField와 같은 틀이다. 값은 '2026-12-26' 문자열이다.
// 달력 코드가 로그인 화면까지 따라가지 않게 TextField와 파일을 나눴다.
const model = defineModel({
  type: String,
  required: true,
});

const props = defineProps({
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

const describedBy = computed(() => {
  if (props.error) return `${props.id}-error`;
  return props.hint ? `${props.id}-hint` : undefined;
});
</script>

<template>
  <Field
    class="min-w-0 gap-2"
    :data-invalid="error ? 'true' : undefined"
  >
    <FieldLabel
      :id="`${id}-label`"
      :for="id"
      class="font-semibold text-foreground"
    >
      {{ label }}
    </FieldLabel>
    <DatePicker
      :id="id"
      v-model="model"
      :label="label"
      :labelledby="`${id}-label`"
      :describedby="describedBy"
      :invalid="Boolean(error)"
      :min="min"
      :max="max"
    />
    <FieldError
      v-if="error"
      :id="`${id}-error`"
      :message="error"
    />
    <FieldDescription
      v-else-if="hint"
      :id="`${id}-hint`"
      class="mt-0! text-[13px]"
    >
      {{ hint }}
    </FieldDescription>
  </Field>
</template>
