<script setup>
import {
  computed,
  onBeforeUnmount,
  reactive,
  ref,
  watch,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { API, signup } from '@/shared/api/endpoints.js';
import { ERROR_ACTION, UNKNOWN_ERROR_MESSAGE, resolveError } from '@/shared/api/errors.js';
import { isRetryableFor, retryUntilDone } from '@/shared/api/retryPolicy.js';
import { safeRedirect } from '@/shared/auth/redirect.js';
import { serverClock } from '@/shared/time/serverClock.js';
import BaseButton from '@/shared/ui/BaseButton.vue';
import FieldError from '@/shared/ui/FieldError.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import TextField from '@/shared/ui/TextField.vue';
import { useFailureNotice } from '@/shared/ui/failureNotice.js';
import {
  GENDER_OPTIONS,
  SIGNUP_FIELDS,
  kstDate,
  toSignupBody,
  validateSignup,
} from './signupForm.js';

// FN-01 회원가입 (docs/02-screens.md, 시안 Signup·SignupError).
// API-01은 503만 자동으로 다시 보낸다. 시간 초과처럼 결과를 모르는 실패는 다시 보내지 않고
// 로그인으로 가입 여부를 확인하게 안내한다 (docs/04-resilience.md 1절).

/** 다시 시도하는 동안 위쪽에 얹는 안내 (시안 LoginBusy와 같은 문구) */
const RETRYING_NOTICE = Object.freeze({
  tone: 'warning',
  title: '접속이 많아 다시 시도하고 있어요',
  description: '화면을 그대로 두세요.',
});

/** 가입 결과를 모를 때 (명세 문구. 시안이 없어 정보 색) */
const UNCERTAIN_MESSAGE = '가입 결과를 확인하지 못했어요. 로그인해 보세요';

const DAY_MS = 24 * 60 * 60 * 1000;
// 생년월일은 오늘보다 이전이어야 한다. 달력에서 오늘부터는 고를 수 없게 한다 (06-open-questions F-83).
// 최종 검사는 validateSignup이 한다. 화면을 여는 때의 서버 시각으로 한 번 정한다
const latestBirthDate = kstDate(serverClock.now() - DAY_MS);

const route = useRoute();
const router = useRouter();

const emptyFields = () => Object.fromEntries(SIGNUP_FIELDS.map((field) => [field, '']));
const form = reactive(emptyFields());
const errors = reactive(emptyFields());
const busy = ref(false);
const failureMessage = ref('');
const showUncertain = ref(false);
// 결과를 모른 채 끝난 가입의 이메일. 같은 이메일로 다시 냈다가 중복이 와도 실패로 단정하지 않는다
const uncertainEmail = ref('');

// 값을 고치면 그 칸의 오류를 지운다. 입력한 값은 지우지 않는다
SIGNUP_FIELDS.forEach((field) => {
  watch(() => form[field], () => {
    errors[field] = '';
  });
});

const {
  failing,
  notice: offlineOrLongNotice,
  markFailed,
  markSucceeded,
} = useFailureNotice('');

const topNotice = computed(() => {
  if (offlineOrLongNotice.value) return offlineOrLongNotice.value;
  if (failing.value) return RETRYING_NOTICE;
  return null;
});

const redirectQuery = computed(() => {
  const redirect = safeRedirect(route.query.redirect);
  return redirect ? { redirect } : {};
});

const loginLink = computed(() => ({ name: 'login', query: redirectQuery.value }));
const uncertainLoginLink = computed(() => ({
  name: 'login',
  query: redirectQuery.value,
  state: { email: uncertainEmail.value },
}));

const inFlight = { controller: null };
onBeforeUnmount(() => inFlight.controller?.abort());

const focusField = (field) => {
  document.getElementById(`signup-${field}`)?.focus();
};

// 고른 성별은 진한 바탕(시안에 없어 날짜 버튼 모양을 따름). 오류가 있으면 빨간 테두리
const genderClass = (value) => {
  if (form.gender === value) return 'border-text bg-text text-white';
  if (errors.gender) return 'border-danger-border bg-surface text-text';
  return 'border-border-strong bg-surface text-text';
};

// 서버가 처리했는지 알 수 없는 실패. 503은 처리 전에 거절한 것이라 자동으로 다시 보냈다
const isUncertain = (error) => error?.kind === 'timeout'
  || error?.kind === 'network'
  || (error?.kind === 'http' && error.status >= 500);

const showFieldErrors = (fieldErrors) => {
  const isField = ({ field }) => Object.hasOwn(errors, field);
  fieldErrors.filter(isField).forEach(({ field, reason }) => {
    errors[field] = reason;
  });
  const rest = fieldErrors.filter((error) => !isField(error));
  if (rest.length > 0 || fieldErrors.length === 0) {
    failureMessage.value = rest.map(({ reason }) => reason).join(' ') || UNKNOWN_ERROR_MESSAGE;
  }
};

const showError = (error, email) => {
  if (isUncertain(error)) {
    uncertainEmail.value = email;
    showUncertain.value = true;
    return;
  }
  const resolved = resolveError(error);
  if (resolved.code === 'EMAIL_DUPLICATED') {
    // 시간 초과 뒤 다시 낸 것이면 앞의 요청으로 가입됐을 수 있다 (FN-01)
    if (uncertainEmail.value === email) {
      showUncertain.value = true;
    } else {
      errors.email = resolved.message;
    }
    return;
  }
  if (resolved.action === ERROR_ACTION.SHOW_FIELD_ERRORS) {
    showFieldErrors(error.fieldErrors ?? []);
    return;
  }
  if (resolved.action === ERROR_ACTION.SHOW_MESSAGE && resolved.message) {
    failureMessage.value = resolved.message;
    return;
  }
  failureMessage.value = UNKNOWN_ERROR_MESSAGE;
};

const submit = async () => {
  if (busy.value) return;
  failureMessage.value = '';
  showUncertain.value = false;
  const found = validateSignup(form, kstDate(serverClock.now()));
  SIGNUP_FIELDS.forEach((field) => {
    errors[field] = found[field] ?? '';
  });
  const firstInvalid = SIGNUP_FIELDS.find((field) => found[field]);
  if (firstInvalid) {
    focusField(firstInvalid);
    return;
  }

  // 누르는 순간 잠근다 (CLAUDE.md 규칙 2)
  busy.value = true;
  const controller = new AbortController();
  inFlight.controller = controller;
  const body = toSignupBody(form);

  try {
    const { code } = await retryUntilDone(
      () => signup(body, { signal: controller.signal }),
      {
        shouldRetry: (error) => isRetryableFor(API.SIGNUP.type, error),
        signal: controller.signal,
        onRetry: markFailed,
      },
    );
    markSucceeded();
    if (code !== 'SIGNUP_COMPLETED') {
      failureMessage.value = UNKNOWN_ERROR_MESSAGE;
      busy.value = false;
      return;
    }
    // 가입 화면으로 돌아오지 않게 replace. 이메일은 주소가 아니라 history.state로 넘긴다
    await router.replace({
      name: 'login',
      query: redirectQuery.value,
      state: { signedUp: true, email: body.email },
    });
  } catch (error) {
    if (controller.signal.aborted) return;
    markSucceeded();
    busy.value = false;
    showError(error, body.email);
  }
};
</script>

<template>
  <div class="mx-auto w-full max-w-[480px]">
    <form
      class="flex flex-col gap-6 rounded-card border border-border bg-surface p-9"
      novalidate
      @submit.prevent="submit"
    >
      <div class="flex flex-col gap-1.5">
        <h1 class="text-[28px] leading-[1.25] font-bold tracking-[-0.02em]">
          회원가입
        </h1>
        <p class="text-[15px] text-text-sub">
          이메일 인증 없이 바로 가입돼요.
        </p>
      </div>
      <NoticeBand
        v-if="topNotice"
        :tone="topNotice.tone"
        :title="topNotice.title"
        :description="topNotice.description"
      />
      <div class="flex flex-col gap-[18px]">
        <TextField
          id="signup-email"
          v-model="form.email"
          label="이메일"
          type="email"
          placeholder="name@example.com"
          autocomplete="email"
          :error="errors.email"
        />
        <TextField
          id="signup-password"
          v-model="form.password"
          label="비밀번호"
          type="password"
          hint="8자 이상, 한글·공백 제외"
          autocomplete="new-password"
          :error="errors.password"
        />
        <TextField
          id="signup-name"
          v-model="form.name"
          label="이름"
          autocomplete="name"
          :error="errors.name"
        />
        <TextField
          id="signup-birthDate"
          v-model="form.birthDate"
          type="date"
          label="생년월일"
          :max="latestBirthDate"
          autocomplete="bday"
          :error="errors.birthDate"
        />
        <div
          role="group"
          aria-labelledby="signup-gender-label"
          class="flex flex-col gap-1.5"
        >
          <span
            id="signup-gender-label"
            class="text-sm font-semibold"
          >
            성별
          </span>
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="(option, index) in GENDER_OPTIONS"
              :id="index === 0 ? 'signup-gender' : undefined"
              :key="option.value"
              type="button"
              :aria-pressed="form.gender === option.value"
              :aria-describedby="errors.gender ? 'signup-gender-error' : undefined"
              class="h-12 cursor-pointer rounded-button border text-[15px] font-medium
                focus-visible:outline-2 focus-visible:outline-offset-2
                focus-visible:outline-primary-text"
              :class="genderClass(option.value)"
              @click="form.gender = option.value"
            >
              {{ option.label }}
            </button>
          </div>
          <FieldError
            v-if="errors.gender"
            id="signup-gender-error"
            :message="errors.gender"
          />
        </div>
        <TextField
          id="signup-phone"
          v-model="form.phone"
          label="전화번호"
          type="tel"
          placeholder="01012345678"
          hint="숫자만 10~11자리"
          autocomplete="tel"
          inputmode="numeric"
          :error="errors.phone"
        />
      </div>
      <NoticeBand
        v-if="showUncertain"
        tone="info"
        :title="UNCERTAIN_MESSAGE"
      >
        <RouterLink
          :to="uncertainLoginLink"
          class="mt-1 self-start text-sm font-semibold text-primary-text
            hover:text-primary-text-hover"
        >
          로그인
        </RouterLink>
      </NoticeBand>
      <NoticeBand
        v-if="failureMessage"
        tone="error"
        :title="failureMessage"
      />
      <BaseButton
        type="submit"
        block
        :busy="busy"
        busy-text="가입하고 있어요"
      >
        가입하기
      </BaseButton>
      <p class="text-center text-[15px] text-text-sub">
        이미 가입했나요?
        <RouterLink
          :to="loginLink"
          class="font-semibold text-primary-text hover:text-primary-text-hover"
        >
          로그인
        </RouterLink>
      </p>
    </form>
  </div>
</template>
