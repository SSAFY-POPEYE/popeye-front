<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { TIME_SLOT_INTERVAL_MINUTES } from '@/shared/config.js';
import { Field, FieldLabel } from '@/shared/shadcn/field/index.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/shadcn/select/index.js';
import BaseButton from '@/shared/ui/BaseButton.vue';
import FieldError from '@/shared/ui/FieldError.vue';
import TextField from '@/shared/ui/TextField.vue';
import { checkSlotSettings, formatInterval, generateTimeSlots } from './hostSlotGenerator.js';

// 방문 시간대 한 번에 만들기 (docs/02-screens.md FN-13). 시안에 없다.
// 하루 시작·종료 시각, 간격, 정원으로 운영 기간의 모든 날짜에 행을 만든다. 만든 행은 부모가 가진다.
// 이 칸들은 보내는 본문에 들어가지 않는다. 검사와 계산은 hostSlotGenerator.js에 있다.
const props = defineProps({
  /** 운영 시작일 2026-12-26. 아직 없으면 '' */
  startDate: {
    type: String,
    required: true,
  },
  /** 운영 종료일 */
  endDate: {
    type: String,
    required: true,
  },
  /** 이미 입력한 시간대 수. 만들면 이 행들이 바뀐다고 미리 알린다 */
  filledCount: {
    type: Number,
    required: true,
  },
  /** 등록을 보내는 중. 만들 수 없다 */
  disabled: {
    type: Boolean,
    default: false,
  },
});

/**
 * 방금 만든 시간대 수. 0이 아니면 결과 문구를 보여준다.
 * 여기의 칸이나 운영 기간을 고치면 여기서, 행을 고치면 부모가 0으로 돌린다
 */
const madeCount = defineModel('madeCount', {
  type: Number,
  required: true,
});

const emit = defineEmits(['generate']);

const FIELDS = ['startTime', 'endTime', 'capacity'];

const settings = reactive({
  startTime: '',
  endTime: '',
  intervalMinutes: TIME_SLOT_INTERVAL_MINUTES[0],
  capacity: '',
});

/** 틀린 채로 눌렀다. 그 뒤로는 고치는 대로 문구가 바뀌고, 만들면 끝난다 */
const failed = ref(false);
const problems = computed(() => checkSlotSettings(settings, props));
const shown = computed(() => (failed.value ? problems.value : {}));

watch([settings, () => props.startDate, () => props.endDate], () => {
  madeCount.value = 0;
});

/** 만들면 바뀌는 행이 있다. 방금 만든 그대로면 다시 만들어도 같은 행이라 알리지 않는다 */
const replaces = computed(() => props.filledCount > 0 && madeCount.value === 0);

const inputId = (field) => `host-generator-${field}`;

const make = () => {
  if (props.disabled) return;
  failed.value = Object.values(problems.value).some(Boolean);
  if (failed.value) {
    const field = FIELDS.find((name) => problems.value[name]);
    if (field) document.getElementById(inputId(field))?.focus();
    return;
  }
  const slots = generateTimeSlots(settings, props);
  emit('generate', slots);
  madeCount.value = slots.length;
};

// 등록 폼 안에 있다. 칸에서 Enter를 누르면 등록이 아니라 시간대를 만든다. 버튼의 Enter는 클릭으로 온다
const onKeydown = (event) => {
  if (event.key !== 'Enter' || event.isComposing) return;
  if (event.target.tagName === 'BUTTON') return;
  event.preventDefault();
  if (!event.repeat) make();
};
</script>

<template>
  <div
    role="group"
    aria-labelledby="host-generator-title"
    class="flex flex-col gap-4 rounded-lg border bg-muted/50 p-5"
    @keydown="onKeydown"
  >
    <div class="flex flex-col gap-1">
      <h3
        id="host-generator-title"
        class="text-base font-semibold"
      >
        한 번에 만들기
      </h3>
      <p class="text-sm text-muted-foreground">
        운영 기간의 날짜마다 같은 시간대를 만들어요. 간격보다 짧게 남는 시간은 만들지 않아요.
      </p>
    </div>
    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(160px,100%),1fr))] gap-4">
      <TextField
        :id="inputId('startTime')"
        v-model="settings.startTime"
        type="time"
        label="하루 시작 시각"
        :error="shown.startTime"
      />
      <TextField
        :id="inputId('endTime')"
        v-model="settings.endTime"
        type="time"
        label="하루 종료 시각"
        :error="shown.endTime"
      />
      <Field class="min-w-0 gap-2">
        <FieldLabel
          :for="inputId('interval')"
          class="font-semibold"
        >
          간격
        </FieldLabel>
        <Select v-model="settings.intervalMinutes">
          <SelectTrigger
            :id="inputId('interval')"
            class="w-full bg-background px-3 text-base data-[size=default]:h-11 md:text-sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="minutes in TIME_SLOT_INTERVAL_MINUTES"
              :key="minutes"
              :value="minutes"
              class="min-h-9"
            >
              {{ formatInterval(minutes) }}
            </SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <TextField
        :id="inputId('capacity')"
        v-model="settings.capacity"
        label="정원(건)"
        inputmode="numeric"
        :error="shown.capacity"
      />
    </div>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <BaseButton
        class="h-11"
        variant="secondary"
        :disabled="disabled"
        :aria-describedby="replaces ? 'host-generator-replace' : undefined"
        @click="make"
      >
        시간대 만들기
      </BaseButton>
      <p
        v-if="replaces"
        id="host-generator-replace"
        class="text-sm text-muted-foreground"
      >
        지금 입력한 시간대 {{ filledCount }}개는 새로 만든 것으로 바뀌어요
      </p>
      <!-- 누른 결과를 읽어 주도록 자리는 늘 둔다 -->
      <div role="status">
        <FieldError
          v-if="shown.common"
          id="host-generator-error"
          :message="shown.common"
        />
        <p
          v-else-if="madeCount > 0"
          class="text-sm font-semibold"
        >
          시간대 {{ madeCount }}개를 만들었어요
        </p>
      </div>
    </div>
  </div>
</template>
