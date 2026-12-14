// 화면 13개 (docs/02-screens.md 1절). 전부 지연 로딩한다.
// meta는 들어올 수 있는 조건이다. requiresAuth와 guestOnly는 app/authGuard.js가 검사하고,
// requiresAdmin은 10단계(관리자 리포트)에서 검사한다.
// focus는 머리말을 메뉴 없이 팝업 이름만 보여주는 화면이다 (shared/ui/AppHeader.vue).
export const routes = [
  {
    path: '/',
    name: 'popup-list',
    component: () => import('@/features/popup/PopupListPage.vue'),
  },
  {
    path: '/popups/:popupId',
    name: 'popup-detail',
    component: () => import('@/features/popup/PopupDetailPage.vue'),
  },
  {
    path: '/signup',
    name: 'signup',
    component: () => import('@/features/auth/SignupPage.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/features/auth/LoginPage.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/popups/:popupId/queue',
    name: 'queue',
    component: () => import('@/features/queue/QueuePage.vue'),
    meta: { requiresAuth: true, focus: true },
  },
  {
    path: '/popups/:popupId/reserve',
    name: 'reserve',
    component: () => import('@/features/reservation/ReservePage.vue'),
    meta: { requiresAuth: true, focus: true },
  },
  {
    path: '/reservations/:reservationId/complete',
    name: 'reservation-complete',
    component: () => import('@/features/reservation/ReservationCompletePage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/my',
    name: 'my',
    component: () => import('@/features/my/MyPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/host/popups',
    name: 'host-popup-list',
    component: () => import('@/features/host/HostPopupListPage.vue'),
    meta: { requiresAuth: true },
  },
  // new를 :popupId보다 먼저 선언한다.
  {
    path: '/host/popups/new',
    name: 'host-popup-new',
    component: () => import('@/features/host/HostPopupNewPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/host/popups/:popupId',
    name: 'host-popup-detail',
    component: () => import('@/features/host/HostPopupDetailPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/admin/reports',
    name: 'admin-report-list',
    component: () => import('@/features/admin/AdminReportListPage.vue'),
    meta: { requiresAuth: true, requiresAdmin: true },
  },
  {
    path: '/admin/reports/:reportId',
    name: 'admin-report-detail',
    component: () => import('@/features/admin/AdminReportDetailPage.vue'),
    meta: { requiresAuth: true, requiresAdmin: true },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/shared/ui/PageNotFound.vue'),
  },
];
