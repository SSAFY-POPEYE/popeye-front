<script setup>
import { computed } from 'vue';
import {
  ChartNoAxesCombinedIcon,
  ChevronDownIcon,
  LogOutIcon,
  StoreIcon,
  TicketIcon,
} from '@lucide/vue';
import { Avatar, AvatarFallback } from '@/shared/shadcn/avatar/index.js';
import { Button } from '@/shared/shadcn/button/index.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/shadcn/dropdown-menu/index.js';

// 머리말의 "OOO 님" 메뉴 (shadcn 실험). 좁은 화면에서는 머리말의 링크가 숨으므로 이 메뉴에 모두 있다.
// 운영 리포트는 관리자에게만 보여준다 (FN-14). 권한 검사는 가드와 서버가 한다.
const props = defineProps({
  /** 로그인 응답의 회원 { name, role } */
  member: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits(['logout']);

const name = computed(() => props.member?.name ?? '');
const initial = computed(() => name.value.trim().slice(0, 1));

const links = computed(() => [
  { label: '마이페이지', icon: TicketIcon, to: { name: 'my' } },
  { label: '팝업 관리', icon: StoreIcon, to: { name: 'host-popup-list' } },
  props.member?.role === 'ADMIN'
    && { label: '운영 리포트', icon: ChartNoAxesCombinedIcon, to: { name: 'admin-report-list' } },
].filter(Boolean));
</script>

<template>
  <DropdownMenu :modal="false">
    <DropdownMenuTrigger as-child>
      <Button
        variant="ghost"
        class="h-11 gap-2 px-2 text-[15px]"
      >
        <Avatar
          size="sm"
          aria-hidden="true"
        >
          <AvatarFallback class="bg-info-soft font-semibold text-link">
            {{ initial }}
          </AvatarFallback>
        </Avatar>
        <span>{{ name }} 님</span>
        <ChevronDownIcon class="text-muted-foreground" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent
      align="end"
      class="w-48"
    >
      <DropdownMenuItem
        v-for="link in links"
        :key="link.label"
        as-child
        class="min-h-10"
      >
        <RouterLink :to="link.to">
          <component :is="link.icon" />
          {{ link.label }}
        </RouterLink>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        class="min-h-10"
        @select="emit('logout')"
      >
        <LogOutIcon />
        로그아웃
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
