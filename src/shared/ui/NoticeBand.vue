<script setup>
import { computed } from 'vue';
import { Alert, AlertDescription, AlertTitle } from '@/shared/shadcn/alert/index.js';
import AppIcon from './AppIcon.vue';

// 안내 띠 (docs/05-design.md 3절). 장애 안내(FN-11)도 이것으로 보여준다.
// 화면 전체를 바꾸지 않고 보던 화면 위에 얹는다. 고장 난 위치와 에러 코드를 쓰지 않는다.
// shadcn Alert는 role="alert"라 읽던 것을 끊는다. 다시 시도하는 중에도 뜨는 안내라 status로 바꾼다.
const props = defineProps({
  /** info: 정보, success: 끝남(가입 직후 등), warning: 다시 시도하는 중, error: 오래 실패함 */
  tone: {
    type: String,
    default: 'info',
    validator: (value) => ['info', 'success', 'warning', 'error'].includes(value),
  },
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    default: '',
  },
});

const TONES = {
  info: {
    box: 'border-info-border bg-info-soft *:[svg]:text-link',
    description: 'text-foreground/80',
    icon: 'info',
  },
  success: {
    box: 'bg-muted/60 *:[svg]:text-link',
    description: 'text-foreground/80',
    icon: 'check',
  },
  warning: {
    box: 'border-warning-border bg-warning-soft text-warning',
    description: 'text-warning',
    icon: 'spinner',
  },
  error: {
    box: 'border-destructive-border bg-destructive-soft text-destructive',
    description: 'text-destructive',
    icon: 'warning',
  },
};

const look = computed(() => TONES[props.tone]);
</script>

<template>
  <Alert
    role="status"
    :class="look.box"
  >
    <AppIcon
      :name="look.icon"
      :size="18"
    />
    <AlertTitle class="text-[15px] font-semibold">
      {{ title }}
    </AlertTitle>
    <AlertDescription
      v-if="description || $slots.default"
      class="flex flex-col gap-1"
      :class="look.description"
    >
      <span v-if="description">{{ description }}</span>
      <slot />
    </AlertDescription>
  </Alert>
</template>
