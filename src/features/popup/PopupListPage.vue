<script setup>
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useServerNow } from '@/shared/time/useServerNow.js';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import EmptyState from '@/shared/ui/EmptyState.vue';
import LoadFailed from '@/shared/ui/LoadFailed.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import PageNav from '@/shared/ui/PageNav.vue';
import PageSkeleton from '@/shared/ui/PageSkeleton.vue';
import { usePausedNotice } from '@/shared/ui/failureNotice.js';
import PopupCard from './PopupCard.vue';
import { useLoadFailed, usePopupList } from './popupQueries.js';

// FN-03 팝업 목록 (docs/02-screens.md). 로그인하지 않아도 볼 수 있다. 시안 Main, ListEmpty, ListFailed.
// 화면 조회라 실패해도 자동으로 다시 조회하지 않는다. 보던 목록이 있으면 지우지 않는다.
// 빈 목록의 "팝업 등록하기"는 로그인하지 않았으면 라우터 가드가 로그인 화면을 거쳐 등록 화면으로 보낸다.

const route = useRoute();

/** 주소의 ?page=N (1부터). 숫자가 아니거나 1보다 작으면 1쪽 */
const page = computed(() => {
  const value = Number.parseInt(String(route.query.page ?? ''), 10);
  return Number.isInteger(value) && value >= 1 ? value : 1;
});

const popupList = usePopupList(page);
const {
  data,
  isFetching,
  isPlaceholderData,
  refetch,
} = popupList;
const loadFailed = useLoadFailed(popupList);
// 연결이 끊겨 이 쪽의 목록을 받지 못하고 멈춰 있으면 오프라인 안내 (FN-11, F-57)
const offlineNotice = usePausedNotice(popupList);

const serverNow = useServerNow();

const items = computed(() => data.value?.items ?? []);
const totalPages = computed(() => data.value?.totalPages ?? 0);

const linkFor = (number) => ({
  name: 'popup-list',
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
</script>

<template>
  <div class="flex flex-col gap-7">
    <div class="flex flex-col gap-1.5">
      <h1 class="text-3xl leading-tight font-bold tracking-tight">
        팝업
      </h1>
      <p class="text-muted-foreground">
        예약 오픈이 빠른 순서로 보여드려요.
      </p>
    </div>

    <NoticeBand
      v-if="offlineNotice"
      :tone="offlineNotice.tone"
      :title="offlineNotice.title"
    />
    <template v-if="data">
      <template v-if="items.length > 0">
        <div
          class="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-5"
          :aria-busy="isPlaceholderData || undefined"
        >
          <PopupCard
            v-for="popup in items"
            :key="popup.popupId"
            :popup="popup"
            :server-now="serverNow"
          />
        </div>
        <PageNav
          v-if="totalPages > 1"
          :page="page"
          :total-pages="totalPages"
          :link-for="linkFor"
        />
      </template>
      <EmptyState
        v-else
        icon="calendar"
        title="지금 예약할 수 있는 팝업이 없어요"
        description="새 팝업이 등록되면 여기에 보여드려요. 회원이면 누구나 팝업을 등록할 수 있어요."
      >
        <ButtonLink
          :to="{ name: 'host-popup-new' }"
          icon="plus"
        >
          팝업 등록하기
        </ButtonLink>
      </EmptyState>
    </template>
    <LoadFailed
      v-else-if="loadFailed"
      title="목록을 불러오지 못했어요"
      :retrying="isFetching"
      @retry="retry"
    />
    <PageSkeleton
      v-else-if="!offlineNotice"
      kind="cards"
    />
  </div>
</template>
