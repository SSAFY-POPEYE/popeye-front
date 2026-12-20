import { readonly, ref } from 'vue';
import { reportClientError } from '@/shared/api/endpoints.js';
import { ApiError } from '@/shared/api/http.js';
import {
  CLIENT_ERROR_MESSAGE_MAX,
  CLIENT_ERROR_PATH_MAX,
  CLIENT_ERROR_STACK_MAX,
  CLIENT_ERROR_VERSION_MAX,
} from '@/shared/config.js';

// 화면 오류와 오류 로그 (docs/04-resilience.md 11절, FN-11, API-18).
// 화면을 그릴 수 없는 오류면 "화면을 다시 불러올게요"를 보여주고, 오류를 API-18로 보낸다.

const ERROR_TYPE = Object.freeze({
  RENDER: 'RENDER_ERROR',
  SCRIPT: 'SCRIPT_ERROR',
  RESOURCE: 'RESOURCE_LOAD_ERROR',
});

/**
 * 화면 오류 상태.
 * null: 없음, 'render': 지금 화면을 그릴 수 없음(화면 대신 안내),
 * 'load': 다음 화면 파일을 받지 못함(보던 화면은 두고 위에 안내)
 */
const crash = ref(null);
export const crashState = readonly(crash);

// Vue errorHandler의 info. 개발 빌드는 'render function' 같은 글이고,
// 운영 빌드는 'https://vuejs.org/error-reference/#runtime-1' 같은 주소다.
// setup, render, 비동기 컴포넌트, 컴포넌트 갱신, 만들고 붙이는 단계의 오류를 "그릴 수 없음"으로 본다.
const RENDER_ERROR_CODES = new Set(['0', '1', '13', '15', 'bc', 'c', 'bm', 'm']);
const RENDER_ERROR_TEXTS = new Set([
  'setup function',
  'render function',
  'async component loader',
  'component update',
  'beforeCreate hook',
  'created hook',
  'beforeMount hook',
  'mounted hook',
]);

const isRenderError = (info) => {
  if (typeof info !== 'string') return false;
  const match = info.match(/#runtime-(\w+)$/);
  return match ? RENDER_ERROR_CODES.has(match[1]) : RENDER_ERROR_TEXTS.has(info);
};

const CHUNK_LOAD_ERROR = /dynamically imported module|Importing a module script failed/i;

// 토큰, 이메일, 전화번호, 주소의 쿼리와 해시를 지운다 (API-18)
const SCRUB_RULES = [
  [/(https?:\/\/[^\s?#)]+)[?#][^\s)]*/g, '$1'],
  [/Bearer\s+[\w.~+/=-]+/gi, 'Bearer [token]'],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[token]'],
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]'],
  [/\b0\d{1,2}[- ]?\d{3,4}[- ]?\d{4}\b/g, '[phone]'],
];

const scrub = (text) => SCRUB_RULES.reduce(
  (result, [pattern, replacement]) => result.replace(pattern, replacement),
  text,
);

const messageOf = (error) => {
  if (error instanceof Error) return error.message || error.name;
  if (typeof error === 'string') return error;
  return '알 수 없는 오류';
};

// API 실패(ApiError)와 사용자가 멈춘 요청은 화면 오류가 아니다. 각 기능이 안내한다
const isIgnored = (error) => {
  return error instanceof ApiError || error?.name === 'AbortError';
};

// 세션 안에서 같은 오류는 한 번만 보낸다
const SENT_KEY = 'popeye.clientErrors';
const sentInMemory = new Set();

const readSent = () => {
  try {
    return JSON.parse(sessionStorage.getItem(SENT_KEY) ?? '[]');
  } catch {
    return [];
  }
};

const markSent = (key) => {
  if (sentInMemory.has(key) || readSent().includes(key)) return false;
  sentInMemory.add(key);
  try {
    sessionStorage.setItem(SENT_KEY, JSON.stringify([...readSent(), key]));
  } catch {
    // 저장소를 쓸 수 없으면 메모리에만 남긴다
  }
  return true;
};

/**
 * 오류를 API-18로 보낸다. 전송 실패는 무시한다. 다시 보내지 않고, 실패를 또 로그로 만들지 않는다.
 * @param {string} errorType ERROR_TYPE의 값
 * @param {unknown} error
 */
const report = (errorType, error) => {
  if (isIgnored(error)) return;
  const message = scrub(messageOf(error)).slice(0, CLIENT_ERROR_MESSAGE_MAX);
  if (!markSent(`${errorType}|${message}`)) return;

  const stack = typeof error?.stack === 'string'
    ? scrub(error.stack).slice(0, CLIENT_ERROR_STACK_MAX)
    : '';
  const appVersion = (import.meta.env.VITE_APP_VERSION ?? '').slice(0, CLIENT_ERROR_VERSION_MAX);
  const body = {
    eventId: crypto.randomUUID(),
    // 명세가 "사용자 기기의 관측 시각"으로 정했다. 서버 시각을 쓰지 않는다
    occurredAt: new Date().toISOString(),
    // 쿼리와 해시를 뺀 경로
    pagePath: window.location.pathname.slice(0, CLIENT_ERROR_PATH_MAX),
    errorType,
    message,
    ...(stack ? { stack } : {}),
    ...(appVersion ? { appVersion } : {}),
  };
  reportClientError(body).catch(() => {});
};

/**
 * 전역 오류를 잡는다. 앱을 mount하기 전에 한 번 부른다.
 * @param {{ app: import('vue').App, router: import('vue-router').Router }} deps
 */
export const installErrorReporting = ({ app, router }) => {
  // 매개변수의 속성을 고치지만, Vue가 정한 설정 방법이라 그대로 쓴다
  app.config.errorHandler = (error, instance, info) => {
    const renderError = isRenderError(info);
    if (renderError) crash.value = 'render';
    report(renderError ? ERROR_TYPE.RENDER : ERROR_TYPE.SCRIPT, error);
    if (import.meta.env.DEV) console.error(error);
  };

  // 화면 조각을 받지 못하면 이동이 실패한다. 보던 화면은 그대로 두고 위에 안내를 얹는다
  router.onError((error) => {
    if (!crash.value) crash.value = 'load';
    const chunkFailed = CHUNK_LOAD_ERROR.test(messageOf(error));
    report(chunkFailed ? ERROR_TYPE.RESOURCE : ERROR_TYPE.SCRIPT, error);
  });

  // 다른 화면으로 옮겨 가면 안내를 지운다. 새 화면이 그리다 실패하면 그때 다시 띄운다
  router.afterEach((to, from, failure) => {
    if (!failure && to.path !== from.path) crash.value = null;
  });

  window.addEventListener('vite:preloadError', (event) => {
    if (!crash.value) crash.value = 'load';
    report(ERROR_TYPE.RESOURCE, event.payload);
  });

  window.addEventListener('error', (event) => {
    report(ERROR_TYPE.SCRIPT, event.error ?? event.message);
  });

  window.addEventListener('unhandledrejection', (event) => {
    report(ERROR_TYPE.SCRIPT, event.reason);
  });
};
