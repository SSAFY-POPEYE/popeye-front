<script setup>
import { computed } from 'vue';
import FieldError from './FieldError.vue';

// 라벨, 입력, 도움말, 오류 (docs/05-design.md 3절, 시안 Signup·SignupError).
// 오류가 나도 입력한 값을 지우지 않는다 (CLAUDE.md 규칙 3). 오류가 있으면 도움말 대신 보여준다.
const model = defineModel({
  type: String,
  required: true,
});

const props = defineProps({
  /** 입력의 id. 라벨과 오류 문구가 이 값으로 이어진다 */
  id: {
    type: String,
    required: true,
  },
  label: {
    type: String,
    required: true,
  },
  type: {
    type: String,
    default: 'text',
    validator: (value) => ['text', 'email', 'password', 'tel'].includes(value),
  },
  placeholder: {
    type: String,
    default: '',
  },
  /** 칸 아래의 회색 도움말. 예: "8자 이상" */
  hint: {
    type: String,
    default: '',
  },
  /** 칸 아래의 오류 문구. 있으면 테두리를 빨갛게 바꾼다 */
  error: {
    type: String,
    default: '',
  },
  autocomplete: {
    type: String,
    default: '',
  },
  inputmode: {
    type: String,
    default: '',
  },
});

const errorId = computed(() => `${props.id}-error`);
const hintId = computed(() => `${props.id}-hint`);

const describedBy = computed(() => {
  if (props.error) return errorId.value;
  if (props.hint) return hintId.value;
  return undefined;
});
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1.5">
    <label
      :for="id"
      class="text-sm font-semibold"
    >
      {{ label }}
    </label>
    <input
      :id="id"
      v-model="model"
      :type="type"
      :placeholder="placeholder || undefined"
      :autocomplete="autocomplete || undefined"
      :inputmode="inputmode || undefined"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      class="h-12 w-full min-w-0 rounded-button border bg-surface px-3.5 text-base text-text"
      :class="[
        error ? 'border-danger-border' : 'border-border-strong',
        'focus-visible:outline-2 focus-visible:-outline-offset-1',
        'focus-visible:outline-primary-text',
      ]"
    >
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
