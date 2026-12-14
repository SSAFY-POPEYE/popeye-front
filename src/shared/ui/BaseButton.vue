<script setup>
import { computed } from 'vue';
import AppIcon from './AppIcon.vue';

// 누르는 순간 잠근다 (CLAUDE.md 규칙 2). 부모가 click 처리기 안에서 바로 busy를 켜면
// 다음 클릭이 오기 전에 disabled가 걸린다. 서버 응답을 기다리지 않는다.
const props = defineProps({
  variant: {
    type: String,
    default: 'primary',
    validator: (value) => ['primary', 'secondary'].includes(value),
  },
  type: {
    type: String,
    default: 'button',
    validator: (value) => ['button', 'submit'].includes(value),
  },
  /** 진행 중. 잠그고 busyText와 도는 표시를 보여준다 */
  busy: {
    type: Boolean,
    default: false,
  },
  /** 진행 중 문구. 예: "번호표 발급 중" */
  busyText: {
    type: String,
    default: '',
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  /** 앞에 붙일 아이콘 (AppIcon의 name) */
  icon: {
    type: String,
    default: '',
  },
  /** 가로를 꽉 채운다 */
  block: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['click']);

const locked = computed(() => props.busy || props.disabled);

const BASE_CLASS = [
  'text-base font-semibold',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-text',
];

// 시안: 진행 중은 꺼진 바탕에 본문 글자, 꺼짐은 꺼진 바탕에 흐린 글자
const STATE_CLASS = {
  busy: 'cursor-progress border-disabled bg-disabled text-text',
  disabled: 'cursor-not-allowed border-disabled bg-disabled text-disabled-text',
  secondary: 'cursor-pointer border-border-strong bg-surface text-text',
  primary: 'cursor-pointer border-primary bg-primary text-white',
};

const stateClass = computed(() => {
  if (props.busy) return STATE_CLASS.busy;
  if (props.disabled) return STATE_CLASS.disabled;
  return STATE_CLASS[props.variant];
});

const onClick = (event) => {
  if (locked.value) return;
  emit('click', event);
};
</script>

<template>
  <button
    :type="type"
    :disabled="locked"
    :aria-busy="busy || undefined"
    class="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-button border px-6"
    :class="[BASE_CLASS, stateClass, { 'w-full': block }]"
    @click="onClick"
  >
    <AppIcon
      v-if="busy"
      name="spinner"
      :size="18"
    />
    <AppIcon
      v-else-if="icon"
      :name="icon"
      :size="18"
    />
    <span v-if="busy && busyText">{{ busyText }}</span>
    <span v-else><slot /></span>
  </button>
</template>
