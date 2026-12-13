<script setup>
import AppIcon from './AppIcon.vue';
import BaseButton from './BaseButton.vue';

// 화면 조회(목록, 상세, 마이페이지)가 실패했을 때 (FN-11). 자동으로 다시 조회하지 않는다.
// 시안: ListFailed
defineProps({
  /** 명세 문구는 "불러오지 못했어요". 화면에 맞게 바꿔 넘긴다 */
  title: {
    type: String,
    default: '불러오지 못했어요',
  },
  description: {
    type: String,
    default: '',
  },
  /** 다시 시도를 눌러 조회하는 중 */
  retrying: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['retry']);
</script>

<template>
  <section
    class="flex flex-col items-center gap-3 rounded-card border border-border bg-surface px-6 py-18
      text-center"
  >
    <span class="flex size-14 items-center justify-center rounded-full bg-track text-text-sub">
      <AppIcon
        name="warning"
        :size="26"
      />
    </span>
    <h2 class="text-[22px] leading-[1.35] font-bold tracking-[-0.01em]">
      {{ title }}
    </h2>
    <p
      v-if="description"
      class="max-w-[420px] text-[15px] text-text-sub"
    >
      {{ description }}
    </p>
    <div class="mt-2">
      <BaseButton
        variant="secondary"
        icon="refresh"
        :busy="retrying"
        @click="emit('retry')"
      >
        다시 시도
      </BaseButton>
    </div>
  </section>
</template>
