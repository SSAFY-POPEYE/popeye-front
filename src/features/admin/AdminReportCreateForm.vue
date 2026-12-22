<script setup>
import {
  computed,
  reactive,
  ref,
  watch,
} from 'vue';
import { UNKNOWN_ERROR_MESSAGE } from '@/shared/api/errors.js';
import { ADMIN_REPORT_MAX_MINUTES } from '@/shared/config.js';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/shadcn/card/index.js';
import { kstDate } from '@/shared/time/kst.js';
import { serverClock } from '@/shared/time/serverClock.js';
import { useServerNow } from '@/shared/time/useServerNow.js';
import BaseButton from '@/shared/ui/BaseButton.vue';
import DateTimeField from '@/shared/ui/DateTimeField.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';
import TextField from '@/shared/ui/TextField.vue';
import {
  REPORT_FIELDS,
  emptyReportForm,
  fromServerErrors,
  toReportBody,
  validateReportForm,
} from './adminReportForm.js';
import { CREATE_OUTCOME, useCreateAdminReport } from './useCreateAdminReport.js';

// FN-15 리포트 만들기 (docs/02-screens.md). 시안이 없어 팝업 등록(HostNew)의 칸과 띠를 따른다.
// 화면에서 먼저 검사하고, 서버가 거절하면 fieldErrors를 같은 칸 아래에 보여준다. 입력은 지우지 않는다.
// 제출과 재전송 규칙은 useCreateAdminReport.js에 있다.

const emit = defineEmits(['forbidden']);

const ROW_CLASS = 'grid items-start grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-4';

const form = reactive(emptyReportForm());

// 구간은 지나간 시각만 고른다. 날짜 칸에서 오늘 뒤를 고를 수 없게 한다 (06-open-questions F-83).
// 최종 검사는 validateReportForm이 한다. 오늘은 서버 시각의 한국 날짜다
const serverNow = useServerNow();
const today = computed(() => kstDate(serverNow.value));
const errors = reactive(Object.fromEntries(REPORT_FIELDS.map((field) => [field, ''])));
/** 칸을 찾지 못한 서버의 문구 */
const restErrors = ref([]);

const {
  busy,
  outcome,
  forbidden,
  notice,
  submit,
  discardKey,
} = useCreateAdminReport();

// 입력을 하나라도 고치면 다음 만들기는 새 키로 보낸다 (04 4절 "입력을 고치기 전까지는 같은 키")
watch(form, discardKey, { deep: true });

// 값을 고치면 그 칸의 오류를 지운다. 입력한 값은 지우지 않는다
REPORT_FIELDS.forEach((field) => {
  watch(() => form[field], () => {
    errors[field] = '';
  });
});

// 서버가 관리자가 아니라고 하면 목록 화면이 "찾을 수 없는 페이지예요"를 그린다 (FN-14)
watch(forbidden, (value) => {
  if (value) emit('forbidden');
});

const showErrors = (found) => {
  REPORT_FIELDS.forEach((field) => {
    errors[field] = found[field] ?? '';
  });
  const first = REPORT_FIELDS.find((field) => found[field]);
  if (first) document.getElementById(`report-${first}`)?.focus();
};

const create = async () => {
  if (busy.value) return;
  restErrors.value = [];
  const found = validateReportForm(form, serverClock.now());
  showErrors(found);
  if (Object.keys(found).length > 0) return;

  const result = await submit(toReportBody(form));
  if (!result) return;
  const fromServer = fromServerErrors(result.fieldErrors);
  const nothingMatched = Object.keys(fromServer.fields).length === 0
    && fromServer.rest.length === 0;
  restErrors.value = nothingMatched ? [UNKNOWN_ERROR_MESSAGE] : fromServer.rest;
  showErrors(fromServer.fields);
};
</script>

<template>
  <form
    novalidate
    @submit.prevent="create"
  >
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">
          <h2>리포트 만들기</h2>
        </CardTitle>
        <CardDescription>
          구간은 {{ ADMIN_REPORT_MAX_MINUTES }}분 이하로 골라 주세요. 숫자를 집계한 뒤 AI가 해석해요.
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-5">
        <!-- 보내는 동안에는 입력을 잠근다. 보낸 본문과 화면이 달라지지 않게 -->
        <fieldset
          class="m-0 flex min-w-0 flex-col gap-5 border-0 p-0"
          :disabled="busy"
        >
          <div :class="ROW_CLASS">
            <DateTimeField
              id="report-from"
              v-model="form.from"
              label="시작 시각"
              :max-date="today"
              :error="errors.from"
            />
            <DateTimeField
              id="report-to"
              v-model="form.to"
              label="끝 시각"
              :max-date="today"
              :error="errors.to"
            />
          </div>
          <TextField
            id="report-memo"
            v-model="form.memo"
            label="메모"
            hint="무엇을 한 구간인지 적어 주세요. 예: LT-01 3차"
            :error="errors.memo"
          />
        </fieldset>

        <!-- 보내는 동안과 보낸 뒤의 안내는 누른 버튼 가까이에 둔다 -->
        <NoticeBand
          v-if="restErrors.length > 0"
          tone="error"
          title="입력한 내용을 확인해 주세요"
        >
          <p
            v-for="reason in restErrors"
            :key="reason"
            class="text-sm"
          >
            {{ reason }}
          </p>
        </NoticeBand>
        <NoticeBand
          v-if="notice"
          :tone="notice.tone"
          :title="notice.title"
          :description="notice.description"
        />
        <NoticeBand
          v-else-if="outcome && outcome.kind === CREATE_OUTCOME.METRICS_DOWN"
          tone="error"
          :title="outcome.message"
        >
          <div class="flex">
            <BaseButton
              type="submit"
              variant="secondary"
              icon="refresh"
            >
              다시 시도
            </BaseButton>
          </div>
        </NoticeBand>
        <NoticeBand
          v-else-if="outcome"
          :tone="outcome.kind === CREATE_OUTCOME.FAILED ? 'error' : 'info'"
          :title="outcome.message"
        />

        <div class="flex justify-end">
          <BaseButton
            type="submit"
            :busy="busy"
            busy-text="분석하고 있어요"
          >
            리포트 만들기
          </BaseButton>
        </div>
      </CardContent>
    </Card>
  </form>
</template>
