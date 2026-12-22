<script setup>
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { useQueryClient } from '@tanstack/vue-query';
import { storeToRefs } from 'pinia';
import { useAuthStore } from '@/shared/auth/authStore.js';
import { loginLocation, safeRedirect } from '@/shared/auth/redirect.js';
import FocusLeaveDialog from './FocusLeaveDialog.vue';
import { headerContext, leaveQuestion } from './headerContext.js';

// 머리말 (docs/05-design.md 3절, 시안 Login·My의 머리말).
// 손님: 팝업 · 로그인 · 회원가입. 회원: 팝업 · 마이페이지 · "OOO 님" · 로그아웃.
// 관리자(role ADMIN)에게만 마이페이지 뒤에 운영 리포트를 보여준다 (FN-14). 권한 검사는 가드와 서버가 한다.
// 로그인과 회원가입 링크는 지금 보던 화면을 돌아올 곳으로 넘긴다 (FN-02).
// 대기·예약 화면(route.meta.focus)은 시안 QueueWaiting처럼 메뉴 대신 팝업 이름(headerContext)만
// 보여준다 (서산 결정 12-14). 그 화면이 나갈 때 물을 내용(leaveQuestion)을 정했으면 로고는 확인 창을
// 여는 버튼이 된다 (서산 결정 12-22).

const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const auth = useAuthStore();
const { isLoggedIn, member } = storeToRefs(auth);

const focus = computed(() => route.meta.focus === true);
const logo = computed(() => (leaveQuestion.value
  ? { is: 'button', type: 'button' }
  : { is: RouterLink, to: { name: 'popup-list' } }));

/** 나가기 확인 창이 열려 있는가 */
const asking = ref(false);

// 물을 내용이 없으면 로고는 링크이고, 이동은 RouterLink가 한다
const onLogoClick = () => {
  asking.value = leaveQuestion.value !== null;
};

// 창이 열려 있어도 화면의 조회와 자동 입장은 계속된다. 물을 내용이 없어지거나(만료 등) 화면이 바뀌면 닫는다.
// 다음 화면이 바로 자기 내용을 정해도 닫히게 주소를 함께 본다. 같은 화면에서 문구만 바뀌면 열어 둔다
watch(() => leaveQuestion.value && route.path, () => {
  asking.value = false;
});

const leave = () => {
  asking.value = false;
  router.push({ name: 'popup-list' });
};

// 로그인·가입 화면에서는 그 화면이 받은 돌아올 곳을 이어 준다
const returnPath = computed(() => (
  route.meta.guestOnly ? safeRedirect(route.query.redirect) : route.fullPath
));

const loginTo = computed(() => loginLocation(returnPath.value ?? undefined));

const signupTo = computed(() => {
  const redirect = safeRedirect(returnPath.value);
  if (!redirect || redirect === '/') return { name: 'signup' };
  return { name: 'signup', query: { redirect } };
});

// 로그아웃 API는 없다. 토큰과 이전 회원의 조회 결과를 지우고 팝업 목록으로 간다 (06 C-1)
const logout = () => {
  auth.signOut();
  queryClient.clear();
  router.replace({ name: 'popup-list' });
};

const NAV_LINK_CLASS = [
  'inline-flex min-h-11 items-center rounded-lg px-3',
  'text-[15px] font-medium text-text',
];
</script>

<template>
  <header
    class="flex min-h-16 flex-wrap items-center justify-between gap-4 border-b border-border
      bg-surface px-8 py-2"
  >
    <component
      :is="logo.is"
      :to="logo.to"
      :type="logo.type"
      class="inline-flex min-h-11 cursor-pointer items-center gap-2 text-[20px] font-extrabold
        tracking-[-0.02em] text-text"
      @click="onLogoClick"
    >
      <svg
        aria-hidden="true"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        class="flex-none"
      >
        <circle
          cx="12"
          cy="12"
          r="11"
          class="fill-text"
        />
        <circle
          cx="15.5"
          cy="9.5"
          r="4"
          class="fill-surface"
        />
      </svg>
      <span>POP-EYE</span>
    </component>
    <span
      v-if="focus"
      class="text-sm text-text-sub"
    >
      {{ headerContext }}
    </span>
    <nav
      v-else
      aria-label="주요 메뉴"
      class="flex flex-wrap items-center gap-1"
    >
      <RouterLink
        :to="{ name: 'popup-list' }"
        :class="NAV_LINK_CLASS"
      >
        팝업
      </RouterLink>
      <template v-if="isLoggedIn">
        <RouterLink
          :to="{ name: 'my' }"
          :class="NAV_LINK_CLASS"
        >
          마이페이지
        </RouterLink>
        <RouterLink
          v-if="member?.role === 'ADMIN'"
          :to="{ name: 'admin-report-list' }"
          :class="NAV_LINK_CLASS"
        >
          운영 리포트
        </RouterLink>
        <span class="ml-2 text-[15px] font-medium text-text">{{ member?.name }} 님</span>
        <button
          type="button"
          class="cursor-pointer"
          :class="NAV_LINK_CLASS"
          @click="logout"
        >
          로그아웃
        </button>
      </template>
      <template v-else>
        <RouterLink
          :to="loginTo"
          :class="NAV_LINK_CLASS"
        >
          로그인
        </RouterLink>
        <RouterLink
          :to="signupTo"
          class="inline-flex min-h-11 items-center justify-center rounded-button border
            border-border-strong bg-surface px-4 text-[15px] font-semibold text-text"
        >
          회원가입
        </RouterLink>
      </template>
    </nav>
  </header>
  <FocusLeaveDialog
    v-if="asking && leaveQuestion"
    :description="leaveQuestion.description"
    :stay-text="leaveQuestion.stayText"
    @stay="asking = false"
    @leave="leave"
  />
</template>
