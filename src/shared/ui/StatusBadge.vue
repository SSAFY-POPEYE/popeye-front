<script setup>
import { computed } from 'vue';
import { Badge } from '@/shared/shadcn/badge/index.js';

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

const LOOKS = {
  neutral: { variant: 'secondary', class: '' },
  primary: { variant: 'secondary', class: 'bg-info-soft text-link' },
  muted: { variant: 'outline', class: 'text-muted-foreground' },
};

const look = computed(() => LOOKS[props.tone]);
</script>

<template>
  <Badge
    :variant="look.variant"
    class="h-6 px-2.5 font-semibold"
    :class="look.class"
  >
    {{ label }}
  </Badge>
</template>
