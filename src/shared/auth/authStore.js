import { computed, ref } from 'vue';
import { defineStore } from 'pinia';

// 로그인 정보 (docs/04-resilience.md 9절, 06-open-questions A-2·C-1).
// 지금은 응답 본문의 토큰을 localStorage에 두고 Authorization: Bearer로 보낸다 (이준희 확인 12-14).
// HttpOnly 쿠키로 바꿀 때 고칠 곳은 이 파일과 shared/api/http.js 두 곳이다.
// 탭을 닫았다 열어도 대기 화면으로 돌아와야 해서 sessionStorage가 아니라 localStorage에 둔다.
// 만료는 화면에서 미리 판단하지 않는다. 서버가 401로 알려 준다.

const STORAGE_KEY = 'popeye.auth';

/**
 * @typedef {Object} Member API-02의 member
 * @property {string} memberId
 * @property {string} name
 * @property {'USER'|'ADMIN'} role
 */

/**
 * 저장된 값을 읽는다. 없거나 모양이 깨졌으면 로그인하지 않은 상태로 시작한다.
 * @returns {{ accessToken: string, member: Member } | null}
 */
const readSaved = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (typeof saved?.accessToken !== 'string' || !saved.accessToken) return null;
    if (typeof saved.member?.name !== 'string') return null;
    return saved;
  } catch {
    return null;
  }
};

const write = (value) => {
  try {
    if (value) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // 저장소를 쓸 수 없는 환경(사생활 보호 모드 등)이면 이 탭의 메모리에만 둔다
  }
};

export const useAuthStore = defineStore('auth', () => {
  const saved = readSaved();
  /** @type {import('vue').Ref<string|null>} */
  const accessToken = ref(saved?.accessToken ?? null);
  /** @type {import('vue').Ref<Member|null>} */
  const member = ref(saved?.member ?? null);

  const isLoggedIn = computed(() => accessToken.value !== null);

  /**
   * 로그인 응답(API-02의 data)을 저장한다.
   * @param {import('@/shared/api/endpoints.js').LoginData} loginData
   */
  const signIn = (loginData) => {
    accessToken.value = loginData.accessToken;
    member.value = {
      memberId: loginData.member.memberId,
      name: loginData.member.name,
      role: loginData.member.role,
    };
    write({ accessToken: accessToken.value, member: member.value });
  };

  /** 토큰과 회원 정보를 지운다. 로그아웃 API는 없다 (03-api API-02) */
  const signOut = () => {
    accessToken.value = null;
    member.value = null;
    write(null);
  };

  return {
    accessToken,
    member,
    isLoggedIn,
    signIn,
    signOut,
  };
});
