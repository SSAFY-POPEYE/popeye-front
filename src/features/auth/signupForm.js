// 회원가입 입력 검사와 보낼 본문 (docs/02-screens.md FN-01, docs/03-api.md API-01).
// 화면에서 먼저 검사하고(서산 결정 12-14), 서버의 fieldErrors도 같은 칸 아래에 보여준다.
// 최종 판단은 서버가 한다. 아래 길이는 API-01 검증 규칙(제안)을 옮긴 것이라 서버 값이 바뀌면 함께 고친다.

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\d{10,11}$/;
const BIRTH_DATE_PATTERN = /^(\d{4})[.-](\d{1,2})[.-](\d{1,2})$/;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 성별 선택지. 문구는 06-open-questions C-12 */
export const GENDER_OPTIONS = Object.freeze([
  { value: 'FEMALE', label: '여성' },
  { value: 'MALE', label: '남성' },
  { value: 'UNDISCLOSED', label: '선택 안 함' },
]);

/** 칸의 이름. API-01 본문과 fieldErrors의 field와 같다. 화면 순서이기도 하다 */
export const SIGNUP_FIELDS = Object.freeze([
  'email',
  'password',
  'name',
  'birthDate',
  'gender',
  'phone',
]);

/**
 * @typedef {Object} SignupForm 화면에 입력한 그대로의 값
 * @property {string} email
 * @property {string} password
 * @property {string} name
 * @property {string} birthDate 2001.01.01 또는 2001-01-01
 * @property {string} gender GENDER_OPTIONS의 value. 고르지 않았으면 ''
 * @property {string} phone
 */

/**
 * 서버 시각의 한국 날짜. 기기 시계와 시간대를 쓰지 않는다 (CLAUDE.md 규칙 6).
 * @param {number} serverNowMs serverClock.now()
 * @returns {string} 2026-12-14
 */
export const kstDate = (serverNowMs) => {
  return new Date(serverNowMs + KST_OFFSET_MS).toISOString().slice(0, 10);
};

/**
 * 생년월일 입력을 2001-01-01 모양으로 바꾼다. 없는 날짜(2월 30일)나 다른 모양이면 null.
 * @param {string} text
 * @returns {string|null}
 */
export const parseBirthDate = (text) => {
  const match = BIRTH_DATE_PATTERN.exec(text.trim());
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid = date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
  return valid ? date.toISOString().slice(0, 10) : null;
};

// 칸마다 틀렸으면 문구, 맞으면 ''. 문구는 시안 SignupError와 같은 말투다 (06-open-questions F)
const RULES = {
  email: ({ email }) => {
    const value = email.trim();
    if (!value) return '이메일을 입력해 주세요';
    if (!EMAIL_PATTERN.test(value)) return '이메일 형식으로 입력해 주세요';
    return '';
  },
  password: ({ password }) => {
    if (password.length < PASSWORD_MIN_LENGTH) return '8자 이상 입력해 주세요';
    if (password.length > PASSWORD_MAX_LENGTH) return '128자 이하로 입력해 주세요';
    return '';
  },
  name: ({ name }) => (name.trim() ? '' : '이름을 입력해 주세요'),
  birthDate: ({ birthDate }, today) => {
    const value = parseBirthDate(birthDate);
    if (!value) return 'YYYY.MM.DD 형식으로 입력해 주세요';
    if (value >= today) return '오늘보다 이전 날짜를 입력해 주세요';
    return '';
  },
  gender: ({ gender }) => (
    GENDER_OPTIONS.some((option) => option.value === gender) ? '' : '성별을 골라 주세요'
  ),
  phone: ({ phone }) => (PHONE_PATTERN.test(phone) ? '' : '숫자 10~11자리로 입력해 주세요'),
};

/**
 * 틀린 칸과 문구를 돌려준다. 모두 맞으면 빈 객체.
 * @param {SignupForm} form
 * @param {string} today kstDate()의 값
 * @returns {Partial<Record<string, string>>}
 */
export const validateSignup = (form, today) => {
  return SIGNUP_FIELDS.reduce((errors, field) => {
    const message = RULES[field](form, today);
    return message ? { ...errors, [field]: message } : errors;
  }, {});
};

/**
 * API-01에 보낼 본문. validateSignup을 통과한 값만 넘긴다.
 * @param {SignupForm} form
 * @returns {import('@/shared/api/endpoints.js').SignupBody}
 */
export const toSignupBody = (form) => {
  return {
    email: form.email.trim(),
    password: form.password,
    name: form.name.trim(),
    birthDate: parseBirthDate(form.birthDate),
    gender: form.gender,
    phone: form.phone,
  };
};
