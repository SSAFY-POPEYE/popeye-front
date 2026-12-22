<script setup>
import { Item, ItemContent, ItemMedia } from '@/shared/shadcn/item/index.js';
import AppIcon from './AppIcon.vue';

// 이름과 값의 목록 (팝업 상세, 팝업 관리 상세, 예약 완료). 값은 글자로만 넣는다. 줄바꿈은 살린다.
defineProps({
  /** { label, value, icon? }[] */
  rows: {
    type: Array,
    required: true,
  },
  /** 좁은 화면에서 이름 아래에 값을 둔다. 표 안처럼 자리가 좁은 곳에서 쓴다 */
  stackable: {
    type: Boolean,
    default: false,
  },
});
</script>

<template>
  <dl class="flex flex-col nums">
    <Item
      v-for="row in rows"
      :key="row.label"
      class="flex-nowrap items-start gap-3 rounded-none border-0 border-b border-border px-0 last:border-b-0"
      :class="{ 'max-sm:flex-col max-sm:gap-0.5 max-sm:py-2.5': stackable }"
    >
      <ItemMedia
        v-if="row.icon"
        class="pt-0.5 text-muted-foreground"
      >
        <AppIcon
          :name="row.icon"
          :size="16"
        />
      </ItemMedia>
      <dt class="w-28 flex-none text-muted-foreground">
        {{ row.label }}
      </dt>
      <ItemContent class="min-w-0">
        <dd
          class="font-medium break-words whitespace-pre-line"
        >
          {{ row.value }}
        </dd>
      </ItemContent>
    </Item>
  </dl>
</template>
