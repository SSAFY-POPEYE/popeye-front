<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { UNKNOWN_ERROR_MESSAGE } from '@/shared/api/errors.js';
import { useAuthStore } from '@/shared/auth/authStore.js';
import { kstDate } from '@/shared/time/kst.js';
import { serverClock } from '@/shared/time/serverClock.js';
import { useServerNow } from '@/shared/time/useServerNow.js';
import { Button } from '@/shared/shadcn/button/index.js';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/shadcn/card/index.js';
import { Field, FieldLabel } from '@/shared/shadcn/field/index.js';
import { Textarea } from '@/shared/shadcn/textarea/index.js';
import AppIcon from '@/shared/ui/AppIcon.vue';
import BaseButton from '@/shared/ui/BaseButton.vue';
import ButtonLink from '@/shared/ui/ButtonLink.vue';
import DateField from '@/shared/ui/DateField.vue';
import DateTimeField from '@/shared/ui/DateTimeField.vue';
import FieldError from '@/shared/ui/FieldError.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import PageBreadcrumb from '@/shared/ui/PageBreadcrumb.vue';
import TextField from '@/shared/ui/TextField.vue';
import HostLeaveDialog from './HostLeaveDialog.vue';
import HostSlotGenerator from './HostSlotGenerator.vue';
import HostTimeSlotRows from './HostTimeSlotRows.vue';
import { maxVisitors } from './hostFormat.js';
import {
  HOST_POPUP_FIELDS,
  capacitySummary,
  emptyTimeSlot,
  fromServerErrors,
  hasErrors,
  hasInput,
  parseDate,
  toHostPopupBody,
  validateHostPopup,
} from './hostPopupForm.js';
import { countFilledRows } from './hostSlotGenerator.js';
import { UNCERTAIN_MESSAGE, useCreateHostPopup } from './useCreateHostPopup.js';

// FN-13 팝업 등록 (docs/02-screens.md). 시안 HostNew, HostNewError.
// 화면에서 먼저 검사하고, 서버가 거절하면 fieldErrors를 같은 칸 아래에 보여준다. 입력은 지우지 않는다.
// 제출과 재전송 규칙은 useCreateHostPopup.js에 있다.

/** 틀린 칸이 있을 때 위쪽 띠 (시안 HostNewError) */
const INVALID_NOTICE = Object.freeze({
  tone: 'error',
  title: '입력한 내용을 확인해 주세요',
  description: '입력한 내용은 그대로 있어요. 표시한 칸을 고치고 다시 등록해 주세요.',
});

const ERROR_FIELDS = [...HOST_POPUP_FIELDS, 'timeSlots'];
const SECTION_TITLE_CLASS = 'text-lg font-semibold';
const SECTION_BODY_CLASS = 'flex flex-col gap-5';
const ROW_CLASS = 'grid items-start grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-4';

const rowIds = { next: 1 };
const newRow = () => {
  const row = emptyTimeSlot(rowIds.next);
  rowIds.next += 1;
  return row;
};

const form = reactive({
  name: '',
  location: '',
  description: '',
  operationStartDate: '',
  operationEndDate: '',
  bookingOpensAt: '',
  maxCompanions: '',
  timeSlots: [newRow()],
});

const errors = reactive(Object.fromEntries(ERROR_FIELDS.map((field) => [field, ''])));
/** 행 id별 { message, invalid } */
const rowErrors = ref({});
/** 칸을 찾지 못한 서버의 문구 */
const restErrors = ref([]);
const showInvalid = ref(false);
/** "한 번에 만들기"로 방금 만든 시간대 수. 그 뒤에 행을 고치거나 더하거나 지우면 0 */
const madeCount = ref(0);

const {
  busy,
  uncertain,
  failureMessage,
  created,
  notice,
  submit,
  discardKey,
} = useCreateHostPopup();

const auth = useAuthStore();

/**
 * 나가기를 물을 것인가 (test-feedback T-12, 06-open-questions F-82). 작성 중일 때만 묻는다.
 * 등록에 성공해 상세로 갈 때와, 로그아웃·로그인 만료로 나갈 때는 묻지 않는다 (이미 로그아웃돼 남아도 등록할 수 없다)
 */
const asksBeforeLeaving = () => hasInput(form) && !created.value && auth.isLoggedIn;

/** 열린 확인 창의 답을 받을 함수. 창이 닫혀 있으면 null */
const leaveAnswer = ref(null);
const confirmOpen = computed(() => leaveAnswer.value !== null);
/** 창을 열기 전에 초점이 있던 곳. "계속 작성하기"면 돌려준다 */
const focusBeforeDialog = { element: null };

const answerLeave = async (leave) => {
  const resolve = leaveAnswer.value;
  leaveAnswer.value = null;
  resolve?.(leave);
  if (leave) return;
  // 창이 닫히고 inert가 풀린 뒤에 초점을 옮길 수 있다
  await nextTick();
  focusBeforeDialog.element?.focus?.();
};

// 앱 안의 이동(뒤로 가기, 취소, 링크, 메뉴). false로 끝나면 Vue Router가 이동을 취소하고 주소를 되돌린다
onBeforeRouteLeave(() => {
  if (!asksBeforeLeaving()) return true;
  // 창이 열린 채로 또 나가려 하면(뒤로 가기를 두 번 등) 앞의 이동만 취소하고 창은 그대로 둔다
  if (leaveAnswer.value) {
    leaveAnswer.value(false);
  } else {
    focusBeforeDialog.element = document.activeElement;
  }
  return new Promise((resolve) => {
    leaveAnswer.value = resolve;
  });
});

// 탭 닫기, 새로고침, 주소 직접 입력. 문구와 모양은 브라우저가 정한다
const warnBeforeUnload = (event) => {
  if (asksBeforeLeaving()) event.preventDefault();
};
onMounted(() => {
  window.addEventListener('beforeunload', warnBeforeUnload);
});
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', warnBeforeUnload);
});

// 입력을 하나라도 고치면 다음 등록은 새 키로 보낸다 (04 4절 "입력을 고치기 전까지는 같은 키")
watch(form, discardKey, { deep: true });

// 값을 고치면 그 칸의 오류를 지운다. 입력한 값은 지우지 않는다
HOST_POPUP_FIELDS.forEach((field) => {
  watch(() => form[field], () => {
    errors[field] = '';
  });
});

const withoutRow = (id) => Object.fromEntries(
  Object.entries(rowErrors.value).filter(([key]) => Number(key) !== id),
);

const updateRow = (id, field, value) => {
  const row = form.timeSlots.find((item) => item.id === id);
  if (!row) return;
  row[field] = value;
  rowErrors.value = withoutRow(id);
  madeCount.value = 0;
};

const focusById = (id) => {
  document.getElementById(id)?.focus();
};

const addRow = async () => {
  const row = newRow();
  form.timeSlots.push(row);
  errors.timeSlots = '';
  madeCount.value = 0;
  await nextTick();
  focusById(`host-slot-${row.id}-date`);
};

// 행 번호가 바뀌므로 "N번 시간대와 겹쳐요" 같은 문구를 남기지 않는다. 다음 등록 때 다시 검사한다
const removeRow = (id) => {
  form.timeSlots = form.timeSlots.filter((row) => row.id !== id);
  rowErrors.value = {};
  madeCount.value = 0;
};

// 한 번에 만들기 (12-22 서산 결정: 있던 행은 모두 새 행으로 바꾼다). 몇 개가 바뀌는지는 누르기 전에 보여준다
const filledCount = computed(() => countFilledRows(form.timeSlots));
const replaceRows = (slots) => {
  form.timeSlots = slots.map((slot) => ({ ...newRow(), ...slot }));
  rowErrors.value = {};
  errors.timeSlots = '';
};

// 날짜 칸에서 고를 수 있는 범위 (06-open-questions F-83). 달력에서 고를 수 없게 할 뿐이고 최종 검사는
// validateHostPopup이 한다. 오늘은 서버 시각의 한국 날짜다
const serverNow = useServerNow();
const today = computed(() => kstDate(serverNow.value));
const startDate = computed(() => parseDate(form.operationStartDate));
const endDate = computed(() => parseDate(form.operationEndDate));
const slotDateRange = computed(() => ({
  min: startDate.value ?? today.value,
  max: endDate.value ?? '',
}));

const capacityNotice = computed(() => {
  const summary = capacitySummary(form);
  if (!summary) return null;
  const { capacity, companions } = summary;
  return {
    title: `한 시간대에 최대 ${maxVisitors(capacity, companions)}명이 와요`,
    description: `정원 ${capacity}건 × (1 + 최대 동반 인원 ${companions}명)으로 계산했어요.`,
  };
});

/** 틀린 첫 칸의 id. 화면 순서대로 찾는다 */
const firstInvalidId = (found) => {
  const field = HOST_POPUP_FIELDS.find((name) => found.fields[name]);
  if (field) return `host-${field}`;
  const row = form.timeSlots.find((item) => found.rows[item.id]);
  if (row) return `host-slot-${row.id}-${found.rows[row.id].invalid[0] ?? 'date'}`;
  return found.fields.timeSlots ? 'host-add-slot' : null;
};

const showErrors = (found) => {
  ERROR_FIELDS.forEach((field) => {
    errors[field] = found.fields[field] ?? '';
  });
  rowErrors.value = found.rows;
  showInvalid.value = hasErrors(found) || restErrors.value.length > 0;
  const id = firstInvalidId(found);
  if (id) focusById(id);
};

const register = async () => {
  if (busy.value) return;
  restErrors.value = [];
  const found = validateHostPopup(form, serverClock.now());
  showErrors(found);
  if (hasErrors(found)) return;

  // 서버의 timeSlots[i]는 보낼 때의 순서다
  const sentRows = [...form.timeSlots];
  const result = await submit(toHostPopupBody(form));
  if (!result) return;
  const fromServer = fromServerErrors(result.fieldErrors, sentRows);
  const nothingMatched = !hasErrors(fromServer) && fromServer.rest.length === 0;
  restErrors.value = nothingMatched ? [UNKNOWN_ERROR_MESSAGE] : fromServer.rest;
  showErrors(fromServer);
};
</script>

<template>
  <div
    class="mx-auto flex w-full max-w-[800px] flex-col gap-7"
    :inert="confirmOpen || undefined"
  >
    <PageBreadcrumb
      :parent="{ label: '팝업 관리', to: { name: 'host-popup-list' } }"
      current="팝업 등록"
    />
    <h1 class="text-3xl leading-tight font-bold tracking-tight">
      팝업 등록
    </h1>

    <NoticeBand
      v-if="showInvalid"
      :tone="INVALID_NOTICE.tone"
      :title="INVALID_NOTICE.title"
      :description="INVALID_NOTICE.description"
    >
      <p
        v-for="reason in restErrors"
        :key="reason"
        class="text-sm"
      >
        {{ reason }}
      </p>
    </NoticeBand>

    <form
      class="flex flex-col gap-7"
      novalidate
      @submit.prevent="register"
    >
      <!-- 보내는 동안에는 입력을 잠근다. 보낸 본문과 화면이 달라지지 않게 -->
      <fieldset
        class="m-0 flex min-w-0 flex-col gap-7 border-0 p-0"
        :disabled="busy"
      >
        <Card>
          <CardHeader>
            <CardTitle :class="SECTION_TITLE_CLASS">
              <h2>기본 정보</h2>
            </CardTitle>
          </CardHeader>
          <CardContent :class="SECTION_BODY_CLASS">
            <TextField
              id="host-name"
              v-model="form.name"
              label="이름"
              :error="errors.name"
            />
            <TextField
              id="host-location"
              v-model="form.location"
              label="장소"
              :error="errors.location"
            />
            <Field
              class="min-w-0 gap-2"
              :data-invalid="errors.description ? 'true' : undefined"
            >
              <FieldLabel
                for="host-description"
                class="font-semibold text-foreground"
              >
                소개
              </FieldLabel>
              <Textarea
                id="host-description"
                v-model="form.description"
                rows="3"
                :aria-invalid="errors.description ? 'true' : undefined"
                :aria-describedby="errors.description ? 'host-description-error' : undefined"
                class="min-h-24 px-3 text-foreground"
              />
              <FieldError
                v-if="errors.description"
                id="host-description-error"
                :message="errors.description"
              />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle :class="SECTION_TITLE_CLASS">
              <h2>일정과 인원</h2>
            </CardTitle>
          </CardHeader>
          <CardContent :class="SECTION_BODY_CLASS">
            <div :class="ROW_CLASS">
              <DateField
                id="host-operationStartDate"
                v-model="form.operationStartDate"
                label="운영 시작일"
                :min="today"
                :error="errors.operationStartDate"
              />
              <DateField
                id="host-operationEndDate"
                v-model="form.operationEndDate"
                label="운영 종료일"
                :min="startDate ?? today"
                :error="errors.operationEndDate"
              />
            </div>
            <div :class="ROW_CLASS">
              <DateTimeField
                id="host-bookingOpensAt"
                v-model="form.bookingOpensAt"
                label="예약 오픈 시각"
                hint="가장 이른 방문 시간대보다 빨라야 해요"
                :min-date="today"
                :error="errors.bookingOpensAt"
              />
              <TextField
                id="host-maxCompanions"
                v-model="form.maxCompanions"
                label="최대 동반 인원"
                inputmode="numeric"
                hint="예약자 한 명이 함께 올 수 있는 인원. 0명도 돼요"
                :error="errors.maxCompanions"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle :class="SECTION_TITLE_CLASS">
              <h2>방문 시간대</h2>
            </CardTitle>
            <CardDescription>
              하나 이상 추가해 주세요. 운영 기간 안에서 서로 겹치지 않아야 해요.
            </CardDescription>
          </CardHeader>
          <CardContent :class="SECTION_BODY_CLASS">
            <HostSlotGenerator
              v-model:made-count="madeCount"
              :start-date="startDate ?? ''"
              :end-date="endDate ?? ''"
              :filled-count="filledCount"
              :disabled="busy"
              @generate="replaceRows"
            />
            <!-- 행이 많으면 이 안에서 스크롤한다. "등록하기"가 너무 멀어지지 않게 -->
            <HostTimeSlotRows
              v-if="form.timeSlots.length > 0"
              class="max-h-[min(520px,70vh)] overflow-y-auto"
              :rows="form.timeSlots"
              :errors="rowErrors"
              :date-range="slotDateRange"
              @update="updateRow"
              @remove="removeRow"
            />
            <FieldError
              v-if="errors.timeSlots"
              id="host-timeSlots-error"
              :message="errors.timeSlots"
            />
            <div class="flex">
              <Button
                id="host-add-slot"
                type="button"
                variant="outline"
                class="h-11 px-4"
                :aria-describedby="errors.timeSlots ? 'host-timeSlots-error' : undefined"
                @click="addRow"
              >
                <AppIcon
                  name="plus"
                  :size="18"
                />
                시간대 추가
              </Button>
            </div>
            <NoticeBand
              v-if="capacityNotice"
              :title="capacityNotice.title"
              :description="capacityNotice.description"
            />
          </CardContent>
        </Card>
      </fieldset>

      <!-- 보내는 동안과 보낸 뒤의 안내는 누른 버튼 가까이에 둔다 -->
      <NoticeBand
        v-if="notice"
        :tone="notice.tone"
        :title="notice.title"
        :description="notice.description"
      />
      <NoticeBand
        v-else-if="uncertain"
        :title="UNCERTAIN_MESSAGE"
      >
        <RouterLink
          :to="{ name: 'host-popup-list' }"
          class="self-start font-semibold"
        >
          팝업 관리 목록
        </RouterLink>
      </NoticeBand>
      <NoticeBand
        v-else-if="failureMessage"
        tone="error"
        :title="failureMessage"
      />

      <div class="flex flex-wrap justify-end gap-2.5">
        <ButtonLink
          :to="{ name: 'host-popup-list' }"
          variant="secondary"
        >
          취소
        </ButtonLink>
        <BaseButton
          type="submit"
          :busy="busy"
          busy-text="등록하고 있어요"
        >
          등록하기
        </BaseButton>
      </div>
    </form>
  </div>

  <HostLeaveDialog
    v-if="confirmOpen"
    @stay="answerLeave(false)"
    @leave="answerLeave(true)"
  />
</template>
