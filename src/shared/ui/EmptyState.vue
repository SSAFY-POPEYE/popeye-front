<script setup>
import AppIcon from './AppIcon.vue';

// 보여줄 것이 없을 때의 안내 (시안 ListEmpty, NotFound). LoadFailed와 같은 틀이다.
// 다음 행동(버튼, 링크)은 기본 슬롯에 넣는다.
defineProps({
  /** AppIcon의 name */
  icon: {
    type: String,
    required: true,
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
</script>

<template>
  <section
    class="flex flex-col items-center gap-3 rounded-card border border-border bg-surface px-6 py-18
      text-center"
  >
    <span class="flex size-14 items-center justify-center rounded-full bg-track text-text-sub">
      <AppIcon
        :name="icon"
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
    <div
      v-if="$slots.default"
      class="mt-2 flex flex-wrap justify-center gap-2.5"
    >
      <slot />
    </div>
  </section>
</template>
