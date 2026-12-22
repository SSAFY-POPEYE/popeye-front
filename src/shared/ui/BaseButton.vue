<script setup>
import { computed } from 'vue';
import { Button } from '@/shared/shadcn/button/index.js';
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

// 잠긴 버튼의 글("번호표 발급 중", "14:00에 열려요")은 읽어야 하므로 shadcn의 흐림(opacity 50%)을 쓰지 않는다
const buttonVariant = computed(() => {
  if (locked.value) return 'secondary';
  return props.variant === 'primary' ? 'default' : 'outline';
});

const lockedClass = computed(() => {
  if (props.busy) return 'disabled:cursor-progress';
  return props.disabled ? 'text-muted-foreground disabled:cursor-not-allowed' : '';
});

const onClick = (event) => {
  if (locked.value) return;
  emit('click', event);
};
</script>

<template>
  <Button
    :type="type"
    :variant="buttonVariant"
    :disabled="locked"
    :aria-busy="busy || undefined"
    class="h-13 px-6 text-base font-semibold disabled:pointer-events-auto disabled:opacity-100"
    :class="[lockedClass, { 'w-full': block }]"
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
  </Button>
</template>
