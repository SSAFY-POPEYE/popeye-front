<script setup>
import {
  computed,
  onBeforeUnmount,
  reactive,
  ref,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { API, login } from '@/shared/api/endpoints.js';
import { ERROR_ACTION, UNKNOWN_ERROR_MESSAGE, resolveError } from '@/shared/api/errors.js';
import { isRetryableFor, retryUntilDone } from '@/shared/api/retryPolicy.js';
import { useAuthStore } from '@/shared/auth/authStore.js';
import { safeRedirect } from '@/shared/auth/redirect.js';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/shared/shadcn/card/index.js';
import { FieldGroup } from '@/shared/shadcn/field/index.js';
import BaseButton from '@/shared/ui/BaseButton.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import TextField from '@/shared/ui/TextField.vue';
import { useFailureNotice } from '@/shared/ui/failureNotice.js';

// FN-02 로그인 (docs/02-screens.md, 시안 Login·LoginError·LoginBusy).
// 성공하면 로그인 전에 보던 화면(redirect)으로, 바로 들어왔으면 팝업 목록으로 간다.
// 401 LOGIN_FAILED는 로그인 화면으로 다시 보내지 않고 이 자리에 오류를 보여준다.

/** 다시 시도하는 동안 위쪽에 얹는 안내 (시안 LoginBusy) */
const RETRYING_NOTICE = Object.freeze({
  tone: 'warning',
  title: '접속이 많아 다시 시도하고 있어요',
  description: '화면을 그대로 두세요.',
});

const SIGNED_UP_NOTICE = Object.freeze({
  tone: 'success',
  title: '가입했어요. 로그인해 주세요',
  description: '',
});

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

// 가입 화면이 넘겨 준 값. 이메일은 주소에 싣지 않고 history.state로 받는다
const arrived = window.history.state ?? {};

const form = reactive({
  email: typeof arrived.email === 'string' ? arrived.email : '',
  password: '',
});
const fieldErrors = reactive({ email: '', password: '' });
const busy = ref(false);
const failureMessage = ref('');
const showSignedUp = ref(arrived.signedUp === true);

const {
  failing,
  notice: offlineOrLongNotice,
  markFailed,
  markSucceeded,
} = useFailureNotice('');

const topNotice = computed(() => {
  if (offlineOrLongNotice.value) return offlineOrLongNotice.value;
  if (failing.value) return RETRYING_NOTICE;
  if (showSignedUp.value) return SIGNED_UP_NOTICE;
  return null;
});

const signupLocation = computed(() => {
  const redirect = safeRedirect(route.query.redirect);
  return redirect ? { name: 'signup', query: { redirect } } : { name: 'signup' };
});

// 화면을 떠나면 진행 중인 요청과 재시도를 멈춘다
const inFlight = { controller: null };
onBeforeUnmount(() => inFlight.controller?.abort());

const isLoginData = (data) => typeof data?.accessToken === 'string'
  && data.accessToken !== ''
  && typeof data.member?.name === 'string';

const focusField = (field) => {
  document.getElementById(`login-${field}`)?.focus();
};

// 서버의 fieldErrors를 맞는 칸 아래에 붙인다. 맞는 칸이 없는 것은 오류 띠에 보여준다
const showFieldErrors = (errors) => {
  const isField = ({ field }) => Object.hasOwn(fieldErrors, field);
  errors.filter(isField).forEach(({ field, reason }) => {
    fieldErrors[field] = reason;
  });
  const rest = errors.filter((error) => !isField(error));
  if (rest.length > 0 || errors.length === 0) {
    failureMessage.value = rest.map(({ reason }) => reason).join(' ') || UNKNOWN_ERROR_MESSAGE;
  }
};

const showError = (error) => {
  const resolved = resolveError(error);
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
  fieldErrors.email = form.email.trim() ? '' : '이메일을 입력해 주세요';
  fieldErrors.password = form.password ? '' : '비밀번호를 입력해 주세요';
  if (fieldErrors.email || fieldErrors.password) {
    focusField(fieldErrors.email ? 'email' : 'password');
    return;
  }

  // 누르는 순간 잠근다 (CLAUDE.md 규칙 2)
  busy.value = true;
  showSignedUp.value = false;
  const controller = new AbortController();
  inFlight.controller = controller;
  const body = { email: form.email.trim(), password: form.password };

  try {
    const { code, data } = await retryUntilDone(
      () => login(body, { signal: controller.signal }),
      {
        shouldRetry: (error) => isRetryableFor(API.LOGIN.type, error),
        signal: controller.signal,
        onRetry: markFailed,
      },
    );
    markSucceeded();
    // 성공 code가 다르면 data의 모양을 믿지 않는다 (docs/04-resilience.md 12절)
    if (code !== 'LOGIN_COMPLETED' || !isLoginData(data)) {
      failureMessage.value = UNKNOWN_ERROR_MESSAGE;
      busy.value = false;
      return;
    }
    auth.signIn(data);
    await router.replace(safeRedirect(route.query.redirect) ?? { name: 'popup-list' });
  } catch (error) {
    if (controller.signal.aborted) return;
    markSucceeded();
    busy.value = false;
    showError(error);
  }
};
</script>

<template>
  <form
    class="mx-auto w-full max-w-md"
    novalidate
    @submit.prevent="submit"
  >
    <Card class="py-8">
      <CardHeader class="px-8">
        <CardTitle>
          <h1 class="page-title">
            로그인
          </h1>
        </CardTitle>
      </CardHeader>
      <CardContent class="flex flex-col gap-6 px-8">
        <NoticeBand
          v-if="topNotice"
          :tone="topNotice.tone"
          :title="topNotice.title"
          :description="topNotice.description"
        />
        <FieldGroup class="gap-5">
          <TextField
            id="login-email"
            v-model="form.email"
            label="이메일"
            type="email"
            placeholder="name@example.com"
            autocomplete="email"
            :error="fieldErrors.email"
          />
          <TextField
            id="login-password"
            v-model="form.password"
            label="비밀번호"
            type="password"
            autocomplete="current-password"
            :error="fieldErrors.password"
          />
        </FieldGroup>
        <NoticeBand
          v-if="failureMessage"
          tone="error"
          :title="failureMessage"
        />
        <BaseButton
          type="submit"
          block
          :busy="busy"
          busy-text="로그인하고 있어요"
        >
          로그인
        </BaseButton>
      </CardContent>
      <CardFooter class="justify-center gap-1.5 px-8 text-muted-foreground">
        아직 회원이 아닌가요?
        <RouterLink
          :to="signupLocation"
          class="font-semibold text-link underline-offset-4 hover:underline"
        >
          회원가입
        </RouterLink>
      </CardFooter>
    </Card>
  </form>
</template>
