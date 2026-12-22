<script setup>
import { computed, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useRoute } from 'vue-router';
import { useAuthStore } from '@/shared/auth/authStore.js';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@/shared/shadcn/item/index.js';
import AppIcon from '@/shared/ui/AppIcon.vue';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import EmptyState from '@/shared/ui/EmptyState.vue';
import LoadFailed from '@/shared/ui/LoadFailed.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import PageNav from '@/shared/ui/PageNav.vue';
import PageSkeleton from '@/shared/ui/PageSkeleton.vue';
import { usePausedNotice } from '@/shared/ui/failureNotice.js';
import { useLoadFailed } from '@/shared/ui/loadFailed.js';
import MyReservationItem from './MyReservationItem.vue';
import { useMyReservations } from './myQueries.js';

// FN-10 마이페이지의 내 예약 (docs/02-screens.md). 시안 My, MyEmpty.
// 화면 조회라 실패해도 자동으로 다시 조회하지 않는다. 보던 목록이 있으면 지우지 않는다.
// 로그인 응답에 이메일이 없어 이름만 보여준다 (06-open-questions F).

const route = useRoute();
const { member } = storeToRefs(useAuthStore());
// 관리자에게만 운영 리포트 링크를 보여준다 (FN-14). 숨기는 것은 편의이고 서버 확인이 기준이다
const isAdmin = computed(() => member.value?.role === 'ADMIN');

/** 주소의 ?page=N (1부터). 숫자가 아니거나 1보다 작으면 1쪽 */
const page = computed(() => {
  const value = Number.parseInt(String(route.query.page ?? ''), 10);
  return Number.isInteger(value) && value >= 1 ? value : 1;
});

const reservationList = useMyReservations(page);
const {
  data,
  isFetching,
  isPlaceholderData,
  refetch,
} = reservationList;
const loadFailed = useLoadFailed(reservationList);
// 연결이 끊겨 이 쪽의 목록을 받지 못하고 멈춰 있으면 오프라인 안내 (FN-11, F-57)
const offlineNotice = usePausedNotice(reservationList);

const items = computed(() => (Array.isArray(data.value?.items) ? data.value.items : []));
const totalPages = computed(() => data.value?.totalPages ?? 0);

const linkFor = (number) => ({
  name: 'my',
  query: number > 1 ? { page: String(number) } : {},
});

// 응답을 기다리는 동안 다시 눌러도 요청을 새로 보내지 않고 기다리던 요청을 쓴다
const retry = () => {
  refetch({ cancelRefetch: false });
};

// 다른 쪽으로 옮기면 목록 맨 위부터 보이게 한다
watch(page, () => {
  window.scrollTo({ top: 0 });
});

/** 다른 화면으로 가는 줄 */
const shortcuts = computed(() => [
  {
    section: '팝업 관리',
    title: '내가 등록한 팝업 보기',
    description: '회원이면 누구나 팝업을 등록할 수 있어요.',
    to: { name: 'host-popup-list' },
  },
  isAdmin.value && {
    section: '운영 리포트',
    title: '운영 리포트 보기',
    description: '구간을 골라 지표와 AI 해석을 봐요.',
    to: { name: 'admin-report-list' },
  },
].filter(Boolean));

const SECTION_TITLE_CLASS = 'text-lg font-semibold';
</script>

<template>
  <div class="mx-auto flex w-full max-w-[880px] flex-col gap-7">
    <div class="flex flex-col gap-1.5">
      <h1 class="text-3xl leading-tight font-bold tracking-tight">
        마이페이지
      </h1>
      <p
        v-if="member"
        class="text-muted-foreground"
      >
        {{ member.name }} 님
      </p>
    </div>

    <section class="flex flex-col gap-3.5">
      <h2 :class="SECTION_TITLE_CLASS">
        내 예약
      </h2>
      <NoticeBand
        v-if="offlineNotice"
        :tone="offlineNotice.tone"
        :title="offlineNotice.title"
      />
      <template v-if="data">
        <template v-if="items.length > 0">
          <ItemGroup
            class="gap-3"
            :aria-busy="isPlaceholderData || undefined"
          >
            <MyReservationItem
              v-for="reservation in items"
              :key="reservation.reservationId"
              :reservation="reservation"
            />
          </ItemGroup>
          <PageNav
            v-if="totalPages > 1"
            :page="page"
            :total-pages="totalPages"
            :link-for="linkFor"
          />
        </template>
        <EmptyState
          v-else
          icon="ticket"
          title="아직 예약이 없어요"
        >
          <ButtonLink :to="{ name: 'popup-list' }">
            팝업 목록으로
          </ButtonLink>
        </EmptyState>
      </template>
      <LoadFailed
        v-else-if="loadFailed"
        title="예약 목록을 불러오지 못했어요"
        description="완료된 예약은 그대로 있어요."
        :retrying="isFetching"
        @retry="retry"
      />
      <PageSkeleton
        v-else-if="!offlineNotice"
        kind="rows"
      />
    </section>

    <section
      v-for="shortcut in shortcuts"
      :key="shortcut.section"
      class="flex flex-col gap-3.5"
    >
      <h2 :class="SECTION_TITLE_CLASS">
        {{ shortcut.section }}
      </h2>
      <Item
        as-child
        variant="outline"
        class="rounded-xl px-6 py-5"
      >
        <RouterLink :to="shortcut.to">
          <ItemContent>
            <ItemTitle class="text-base font-semibold">
              {{ shortcut.title }}
            </ItemTitle>
            <ItemDescription>{{ shortcut.description }}</ItemDescription>
          </ItemContent>
          <ItemActions class="text-muted-foreground">
            <AppIcon name="chevron-right" />
          </ItemActions>
        </RouterLink>
      </Item>
    </section>
  </div>
</template>
