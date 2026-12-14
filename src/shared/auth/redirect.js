// 로그인 뒤 돌아갈 곳 (docs/02-screens.md FN-02, docs/04-resilience.md 9절).
// 돌아갈 경로는 주소의 redirect 쿼리로 넘긴다. 앱 안의 경로만 따른다.

const AUTH_PATHS = ['/login', '/signup'];

/**
 * 따라가도 되는 앱 안 경로면 그대로, 아니면 null.
 * '//evil.example'이나 '/\evil.example'처럼 다른 사이트로 가는 주소는 받지 않는다.
 * @param {unknown} value 라우터 쿼리 값
 * @returns {string|null}
 */
export const safeRedirect = (value) => {
  if (typeof value !== 'string') return null;
  if (!value.startsWith('/')) return null;
  if (value.startsWith('//') || value.startsWith('/\\')) return null;
  const path = value.split(/[?#]/)[0];
  if (AUTH_PATHS.includes(path)) return null;
  return value;
};

/**
 * 로그인 화면의 위치. 지금 보던 경로를 돌아올 곳으로 넘긴다.
 * @param {string} [fromPath] router의 fullPath
 * @returns {import('vue-router').RouteLocationRaw}
 */
export const loginLocation = (fromPath) => {
  const redirect = safeRedirect(fromPath);
  if (!redirect || redirect === '/') return { name: 'login' };
  return { name: 'login', query: { redirect } };
};
