import { watch } from 'vue';
import { configureHttp } from '@/shared/api/http.js';
import { useAuthStore } from '@/shared/auth/authStore.js';
import { useEntryStore } from '@/shared/auth/entryStore.js';
import { loginLocation, safeRedirect } from '@/shared/auth/redirect.js';

// 로그인 정보와 입장 정보를 http.js와 라우터에 연결한다 (docs/04-resilience.md 9절).
// 라우터의 첫 이동보다 먼저 가드를 걸어야 해서 app.use(router) 전에 부른다.

/**
 * @param {Object} options
 * @param {import('vue-router').Router} options.router
 * @param {import('@tanstack/vue-query').QueryClient} options.queryClient
 * @param {import('pinia').Pinia} options.pinia
 */
export const installAuth = ({ router, queryClient, pinia }) => {
  const auth = useAuthStore(pinia);
  const entry = useEntryStore(pinia);

  // 로그아웃되면(로그아웃 버튼, 로그인 만료) 이전 회원의 입장 정보도 지운다
  watch(() => auth.isLoggedIn, (isLoggedIn) => {
    if (!isLoggedIn) entry.clear();
  });

  configureHttp({
    getAccessToken: () => auth.accessToken,
    getEntryToken: () => entry.entryToken,
    // 로그인이 필요한 API가 401을 주면 토큰과 이전 회원의 조회 결과를 지우고 로그인 화면으로 보낸다.
    // 로그인하면 보던 화면으로 돌아온다. 번호표는 서버에 그대로 있다.
    // 여러 요청이 한꺼번에 401을 받아도 이미 로그인 화면이면 다시 옮기지 않는다.
    onUnauthorized: () => {
      auth.signOut();
      queryClient.clear();
      const current = router.currentRoute.value;
      if (current.name === 'login') return;
      router.replace(loginLocation(current.fullPath));
    },
  });

  router.beforeEach((to) => {
    if (to.meta.requiresAuth && !auth.isLoggedIn) return loginLocation(to.fullPath);
    // 관리자가 아니면 관리자 화면이 있다는 것도 알리지 않는다 (02-screens FN-14).
    // 주소는 그대로 두고 "찾을 수 없는 페이지예요"를 그린다. 기준은 서버 확인이고 이것은 편의다.
    if (to.meta.requiresAdmin && auth.member?.role !== 'ADMIN') {
      return {
        name: 'not-found',
        params: { pathMatch: to.path.slice(1).split('/') },
        query: to.query,
        hash: to.hash,
      };
    }
    // 로그인한 사용자가 로그인·가입 화면에 오면 돌아갈 곳이나 팝업 목록으로 보낸다
    if (to.meta.guestOnly && auth.isLoggedIn) {
      return safeRedirect(to.query.redirect) ?? { name: 'popup-list' };
    }
    return true;
  });
};
