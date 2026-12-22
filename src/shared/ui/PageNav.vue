<script setup>
import { computed } from 'vue';
import {
  Pagination,
  PaginationContent,
  PaginationLink,
} from '@/shared/shadcn/pagination/index.js';
import AppIcon from './AppIcon.vue';

// 목록 페이지 이동 (시안 Main 아래). 페이지를 바꾸면 주소가 바뀌므로 shadcn의 버튼 대신 링크로 만든다.
// 번호는 지금 페이지 주변으로 VISIBLE_PAGES개까지 보여준다.
const VISIBLE_PAGES = 5;

const props = defineProps({
  /** 지금 페이지. 1부터 */
  page: {
    type: Number,
    required: true,
  },
  totalPages: {
    type: Number,
    required: true,
  },
  /** 페이지 번호(1부터) → RouterLink의 to */
  linkFor: {
    type: Function,
    required: true,
  },
});

const pages = computed(() => {
  const half = Math.floor(VISIBLE_PAGES / 2);
  const start = Math.max(1, Math.min(props.page - half, props.totalPages - VISIBLE_PAGES + 1));
  const end = Math.min(props.totalPages, start + VISIBLE_PAGES - 1);
  return [...Array(end - start + 1).keys()].map((offset) => start + offset);
});

const steps = computed(() => ({
  prev: { label: '이전 페이지', icon: 'chevron-left', page: props.page - 1 },
  next: { label: '다음 페이지', icon: 'chevron-right', page: props.page + 1 },
}));

const exists = (number) => number >= 1 && number <= props.totalPages;
</script>

<template>
  <!-- RouterLink는 쿼리를 보지 않고 경로가 같으면 aria-current를 붙인다. 쪽마다 경로가 같으므로
       custom으로 <a>를 직접 그려 지금 쪽에만 aria-current를 붙인다 -->
  <Pagination
    aria-label="페이지"
    :page="page"
    :total="totalPages"
    :items-per-page="1"
  >
    <PaginationContent class="flex-wrap justify-center nums">
      <template
        v-for="item in [steps.prev, ...pages, steps.next]"
        :key="item.label ?? item"
      >
        <span
          v-if="item.label && !exists(item.page)"
          role="link"
          aria-disabled="true"
          :aria-label="item.label"
          class="inline-flex size-11 items-center justify-center text-muted-foreground/50"
        >
          <AppIcon
            :name="item.icon"
            :size="18"
          />
        </span>
        <RouterLink
          v-else
          v-slot="{ href, navigate }"
          :to="linkFor(item.page ?? item)"
          custom
        >
          <PaginationLink
            :href="href"
            :is-active="item === page"
            :aria-label="item.label"
            class="size-11"
            @click="navigate"
          >
            <AppIcon
              v-if="item.icon"
              :name="item.icon"
              :size="18"
            />
            <template v-else>
              {{ item }}
            </template>
          </PaginationLink>
        </RouterLink>
      </template>
    </PaginationContent>
  </Pagination>
</template>
