<script setup>
import { computed } from 'vue';
import AppIcon from './AppIcon.vue';

// 목록 페이지 이동 (시안 Main 아래). 페이지를 바꾸면 주소가 바뀌므로 링크로 만든다.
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

const hasPrev = computed(() => props.page > 1);
const hasNext = computed(() => props.page < props.totalPages);

const SQUARE_CLASS = 'inline-flex size-11 items-center justify-center rounded-button border '
  + 'text-[15px] font-semibold nums focus-visible:outline-2 focus-visible:outline-offset-2 '
  + 'focus-visible:outline-primary-text';
const IDLE_CLASS = 'border-border bg-surface text-text';
const CURRENT_CLASS = 'border-text bg-text text-white';
const DISABLED_CLASS = 'cursor-not-allowed border-border bg-surface text-border-strong';
</script>

<template>
  <!-- RouterLink는 쿼리를 보지 않고 경로가 같으면 aria-current를 붙인다. 쪽마다 경로가 같으므로
       custom으로 <a>를 직접 그려 지금 쪽에만 aria-current를 붙인다 -->
  <nav
    aria-label="페이지"
    class="flex flex-wrap items-center justify-center gap-1.5"
  >
    <RouterLink
      v-if="hasPrev"
      v-slot="{ href, navigate }"
      :to="linkFor(page - 1)"
      custom
    >
      <a
        :href="href"
        aria-label="이전 페이지"
        :class="[SQUARE_CLASS, IDLE_CLASS]"
        @click="navigate"
      >
        <AppIcon
          name="chevron-left"
          :size="18"
        />
      </a>
    </RouterLink>
    <span
      v-else
      aria-label="이전 페이지"
      aria-disabled="true"
      :class="[SQUARE_CLASS, DISABLED_CLASS]"
    >
      <AppIcon
        name="chevron-left"
        :size="18"
      />
    </span>

    <RouterLink
      v-for="number in pages"
      :key="number"
      v-slot="{ href, navigate }"
      :to="linkFor(number)"
      custom
    >
      <a
        :href="href"
        :aria-current="number === page ? 'page' : undefined"
        :class="[SQUARE_CLASS, number === page ? CURRENT_CLASS : IDLE_CLASS]"
        @click="navigate"
      >
        {{ number }}
      </a>
    </RouterLink>

    <RouterLink
      v-if="hasNext"
      v-slot="{ href, navigate }"
      :to="linkFor(page + 1)"
      custom
    >
      <a
        :href="href"
        aria-label="다음 페이지"
        :class="[SQUARE_CLASS, IDLE_CLASS]"
        @click="navigate"
      >
        <AppIcon
          name="chevron-right"
          :size="18"
        />
      </a>
    </RouterLink>
    <span
      v-else
      aria-label="다음 페이지"
      aria-disabled="true"
      :class="[SQUARE_CLASS, DISABLED_CLASS]"
    >
      <AppIcon
        name="chevron-right"
        :size="18"
      />
    </span>
  </nav>
</template>
