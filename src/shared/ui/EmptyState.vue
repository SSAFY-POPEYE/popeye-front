<script setup>
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/shared/shadcn/empty/index.js';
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
  /** 제목의 단계. 화면 전체를 대신하면 1 */
  level: {
    type: Number,
    default: 2,
  },
});
</script>

<template>
  <Empty class="border py-16">
    <EmptyHeader class="max-w-md">
      <EmptyMedia variant="icon">
        <AppIcon
          :name="icon"
          :size="22"
        />
      </EmptyMedia>
      <EmptyTitle class="text-xl font-semibold">
        <component :is="`h${level}`">
          {{ title }}
        </component>
      </EmptyTitle>
      <EmptyDescription v-if="description">
        {{ description }}
      </EmptyDescription>
    </EmptyHeader>
    <EmptyContent
      v-if="$slots.default"
      class="max-w-md flex-row flex-wrap justify-center"
    >
      <slot />
    </EmptyContent>
  </Empty>
</template>
