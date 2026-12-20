<script setup>
import { computed } from 'vue';

// 상태를 알리는 알약 모양 표시 (시안 Main, PopupDetail). 색만으로 알리지 않게 글자를 함께 쓴다.
const props = defineProps({
  /** neutral: 예약 예정, primary: 예약 중, muted: 매진처럼 끝난 상태 */
  tone: {
    type: String,
    default: 'neutral',
    validator: (value) => ['neutral', 'primary', 'muted'].includes(value),
  },
  label: {
    type: String,
    required: true,
  },
});

const TONE_CLASS = {
  neutral: 'bg-track text-text',
  primary: 'bg-primary-soft text-primary-text',
  muted: 'bg-track text-text-muted',
};

const toneClass = computed(() => TONE_CLASS[props.tone]);
</script>

<template>
  <span
    class="inline-flex h-7 items-center rounded-bar px-2.5 text-[13px] font-semibold"
    :class="toneClass"
  >
    {{ label }}
  </span>
</template>
