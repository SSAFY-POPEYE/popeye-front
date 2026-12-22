<script setup>
import { Card, CardContent, CardHeader } from '@/shared/shadcn/card/index.js';
import { Skeleton } from '@/shared/shadcn/skeleton/index.js';

// 처음 불러오는 동안의 자리 (shadcn 실험). 앞에는 빈 화면이었다. 받은 내용이 있거나 실패하면 쓰지 않는다.
defineProps({
  /** cards: 카드 격자, rows: 줄 목록, detail: 왼쪽 정보와 오른쪽 상자 */
  kind: {
    type: String,
    required: true,
    validator: (value) => ['cards', 'rows', 'detail'].includes(value),
  },
});
</script>

<template>
  <div role="status">
    <span class="sr-only">불러오고 있어요</span>
    <div
      v-if="kind === 'cards'"
      class="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-5"
    >
      <Card
        v-for="number in 6"
        :key="number"
      >
        <CardHeader>
          <Skeleton class="h-6 w-20 rounded-full" />
          <Skeleton class="mt-2 h-6 w-3/4" />
        </CardHeader>
        <CardContent class="flex flex-col gap-2">
          <Skeleton class="h-4 w-1/2" />
          <Skeleton class="h-4 w-2/3" />
        </CardContent>
      </Card>
    </div>
    <div
      v-else-if="kind === 'rows'"
      class="flex flex-col gap-3"
    >
      <Skeleton
        v-for="number in 4"
        :key="number"
        class="h-16 w-full"
      />
    </div>
    <div
      v-else
      class="flex flex-wrap items-start gap-8"
    >
      <div class="flex min-w-0 flex-[999_1_520px] flex-col gap-4">
        <Skeleton class="h-6 w-20 rounded-full" />
        <Skeleton class="h-9 w-2/3" />
        <Skeleton class="h-5 w-full" />
        <Skeleton class="mt-4 h-52 w-full" />
      </div>
      <Skeleton class="h-60 min-w-0 flex-[1_1_340px]" />
    </div>
  </div>
</template>
