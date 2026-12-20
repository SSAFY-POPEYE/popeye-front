<script setup>
import { computed } from 'vue';
import AppIcon from './AppIcon.vue';

// 안내 띠 (docs/05-design.md 3절). 장애 안내(FN-11)도 이것으로 보여준다.
// 화면 전체를 바꾸지 않고 보던 화면 위에 얹는다. 고장 난 위치와 에러 코드를 쓰지 않는다.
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
    box: 'border-primary-soft-border bg-primary-soft text-text',
    icon: 'text-primary-text',
    iconName: 'info',
  },
  // 시안 Login(가입 직후): 회색 바탕에 파란 체크
  success: {
    box: 'border-border bg-surface-sub text-text',
    icon: 'text-primary-text',
    iconName: 'check',
  },
  warning: {
    box: 'border-warning-soft-border bg-warning-soft text-warning-text',
    icon: 'text-warning-text',
    iconName: 'spinner',
  },
  error: {
    box: 'border-danger-soft-border bg-danger-soft text-danger-text',
    icon: 'text-danger-text',
    iconName: 'warning',
  },
};

const tone = computed(() => TONES[props.tone]);
</script>

<template>
  <div
    role="status"
    class="flex items-start gap-3 rounded-item border px-4 py-3.5"
    :class="tone.box"
  >
    <span
      class="flex pt-px"
      :class="tone.icon"
    >
      <AppIcon :name="tone.iconName" />
    </span>
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <p class="text-[15px] font-semibold">
        {{ title }}
      </p>
      <p
        v-if="description"
        class="text-sm"
      >
        {{ description }}
      </p>
      <slot />
    </div>
  </div>
</template>
