<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  watch,
} from 'vue';
import { useRoute } from 'vue-router';
import {
  ChartNoAxesCombinedIcon,
  ChevronDownIcon,
  LogOutIcon,
  StoreIcon,
  TicketIcon,
} from '@lucide/vue';
import { Button } from '@/shared/shadcn/button/index.js';

// 머리말의 "OOO 님" 메뉴. 좁은 화면에서는 머리말의 링크가 숨으므로 이 메뉴에 모두 있다.
// 운영 리포트는 관리자에게만 보여준다 (FN-14). 권한 검사는 가드와 서버가 한다.
// 모양은 shadcn DropdownMenu이고 동작은 버튼으로 여닫는 링크 목록이다. 모든 화면이 받는 머리말이라
// Reka UI를 쓰지 않는다 (docs/plans/2026-12-22-bundle-size.md).
const props = defineProps({
  /** 로그인 응답의 회원 { name, role } */
  member: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits(['logout']);

const route = useRoute();
const menuId = useId();
const root = ref(null);
const open = ref(false);

const name = computed(() => props.member?.name ?? '');
const initial = computed(() => name.value.trim().slice(0, 1));

const links = computed(() => [
  { label: '마이페이지', icon: TicketIcon, to: { name: 'my' } },
  { label: '팝업 관리', icon: StoreIcon, to: { name: 'host-popup-list' } },
  props.member?.role === 'ADMIN'
    && { label: '운영 리포트', icon: ChartNoAxesCombinedIcon, to: { name: 'admin-report-list' } },
].filter(Boolean));

const close = () => {
  open.value = false;
};

const toggle = () => {
  open.value = !open.value;
};

const onKeydown = async (event) => {
  if (event.key !== 'Escape' || !open.value) return;
  close();
  await nextTick();
  root.value?.querySelector('button')?.focus();
};

// 메뉴 밖으로 Tab을 눌러 나가거나 바깥을 누르면 닫는다
const isOutside = (target) => !root.value?.contains(target);
const onFocusout = (event) => {
  if (event.relatedTarget && isOutside(event.relatedTarget)) close();
};
const onPointerdown = (event) => {
  if (open.value && isOutside(event.target)) close();
};

watch(() => route.fullPath, close);

onMounted(() => {
  document.addEventListener('pointerdown', onPointerdown);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerdown);
});

const ITEM_CLASS = 'flex min-h-10 w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left'
  + ' text-sm outline-none hover:bg-accent focus-visible:bg-accent [&_svg]:size-4';
</script>

<template>
  <div
    ref="root"
    class="relative"
    @keydown="onKeydown"
    @focusout="onFocusout"
  >
    <Button
      variant="ghost"
      class="h-11 gap-2 px-2 text-[15px]"
      :aria-expanded="open"
      :aria-controls="menuId"
      @click="toggle"
    >
      <span
        aria-hidden="true"
        class="flex size-6 flex-none items-center justify-center rounded-full border bg-info-soft
          text-xs font-semibold text-link"
      >{{ initial }}</span>
      <span>{{ name }} 님</span>
      <ChevronDownIcon class="text-muted-foreground" />
    </Button>
    <ul
      v-show="open"
      :id="menuId"
      class="absolute top-full right-0 z-50 mt-1 w-48 rounded-md bg-popover p-1
        text-popover-foreground shadow-md ring-1 ring-foreground/10"
    >
      <li
        v-for="link in links"
        :key="link.label"
      >
        <!-- 지금 화면의 링크를 눌러도 닫히게 한다 -->
        <RouterLink
          :to="link.to"
          :class="ITEM_CLASS"
          @click="close"
        >
          <component :is="link.icon" />
          {{ link.label }}
        </RouterLink>
      </li>
      <li class="mt-1 border-t pt-1">
        <button
          type="button"
          :class="ITEM_CLASS"
          @click="emit('logout')"
        >
          <LogOutIcon />
          로그아웃
        </button>
      </li>
    </ul>
  </div>
</template>
