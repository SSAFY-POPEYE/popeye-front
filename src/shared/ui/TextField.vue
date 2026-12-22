<script setup>
import { computed, ref } from 'vue';
import { EyeIcon, EyeOffIcon } from '@lucide/vue';
import { Field, FieldDescription, FieldLabel } from '@/shared/shadcn/field/index.js';
import { Input } from '@/shared/shadcn/input/index.js';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/shared/shadcn/input-group/index.js';
import FieldError from './FieldError.vue';
import { openPicker } from './openPicker.js';

// 라벨, 입력, 도움말, 오류 (docs/05-design.md 3절, 시안 Signup·SignupError).
// 오류가 나도 입력한 값을 지우지 않는다 (CLAUDE.md 규칙 3). 오류가 있으면 도움말 대신 보여준다.
// 시각은 브라우저 기본 입력(time)을 쓴다. 날짜는 DateField가 달력으로 받는다 (shadcn 실험).
// 비밀번호 칸에는 보기·숨기기 버튼이 있다. 누르기 전에는 늘 가린다.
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
    validator: (value) => ['text', 'email', 'password', 'tel', 'time'].includes(value),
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

const isPassword = computed(() => props.type === 'password');
const revealed = ref(false);

const inputAttrs = computed(() => ({
  id: props.id,
  type: isPassword.value && revealed.value ? 'text' : props.type,
  placeholder: props.placeholder || undefined,
  autocomplete: props.autocomplete || undefined,
  inputmode: props.inputmode || undefined,
  'aria-invalid': props.error ? 'true' : undefined,
  'aria-describedby': describedBy.value,
}));
</script>

<template>
  <Field
    class="min-w-0 gap-2"
    :data-invalid="error ? 'true' : undefined"
  >
    <FieldLabel
      :for="id"
      class="font-semibold text-foreground"
    >
      {{ label }}
    </FieldLabel>
    <InputGroup
      v-if="isPassword"
      class="h-11"
    >
      <InputGroupInput
        v-model="model"
        v-bind="inputAttrs"
        class="h-full px-3 text-foreground"
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-sm"
          variant="ghost"
          :aria-label="revealed ? '비밀번호 숨기기' : '비밀번호 보기'"
          @click="revealed = !revealed"
        >
          <EyeOffIcon v-if="revealed" />
          <EyeIcon v-else />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
    <Input
      v-else
      v-model="model"
      v-bind="inputAttrs"
      class="h-11 bg-background px-3 text-foreground"
      @click="openPicker"
    />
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
