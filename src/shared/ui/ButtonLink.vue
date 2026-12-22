<script setup>
import { computed } from 'vue';
import { cn } from 'cn';
import { buttonVariants } from '@/shared/shadcn/button/index.js';
import AppIcon from './AppIcon.vue';

// 버튼 모양의 이동 링크. 이동은 <a>(RouterLink)로 한다 (docs/05-design.md 6절).
// 모양은 BaseButton과 같다. 예: "로그인하고 줄 서기", "내 예약 보기", "팝업 목록으로"
const props = defineProps({
  /** RouterLink의 to */
  to: {
    type: [String, Object],
    required: true,
  },
  variant: {
    type: String,
    default: 'primary',
    validator: (value) => ['primary', 'secondary'].includes(value),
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

const linkClass = computed(() => cn(
  buttonVariants({ variant: props.variant === 'primary' ? 'default' : 'outline' }),
  'h-13 px-6 text-base font-semibold',
  props.block && 'w-full',
));
</script>

<template>
  <RouterLink
    :to="to"
    data-slot="button"
    :class="linkClass"
  >
    <AppIcon
      v-if="icon"
      :name="icon"
      :size="18"
    />
    <span><slot /></span>
  </RouterLink>
</template>
