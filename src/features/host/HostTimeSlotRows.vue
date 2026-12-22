<script setup>
import { Button } from '@/shared/shadcn/button/index.js';
import { Input } from '@/shared/shadcn/input/index.js';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/shared/shadcn/tooltip/index.js';
import AppIcon from '@/shared/ui/AppIcon.vue';
import FieldError from '@/shared/ui/FieldError.vue';
import { openPicker } from '@/shared/ui/openPicker.js';

// 팝업 등록의 방문 시간대 행 (docs/02-screens.md FN-13, 시안 HostNew·HostNewError).
// 행마다 날짜, 시작 시각, 종료 시각, 정원(건)과 삭제 버튼. 틀린 칸은 빨갛게, 문구는 행 아래에 하나.
// 값은 부모가 가진다. 바뀌면 update로 알린다.
const props = defineProps({
  /** hostPopupForm.js의 TimeSlotRow[] */
  rows: {
    type: Array,
    required: true,
  },
  /** 행 id별 { message, invalid } (hostPopupForm.js의 RowError) */
  errors: {
    type: Object,
    required: true,
  },
  /**
   * 날짜 칸에서 고를 수 있는 범위 { min, max } (2026-12-18 모양, 없으면 ''). 운영 기간에서 부모가 정한다.
   * 달력에서 고를 수 없게 할 뿐이고 최종 검사는 hostPopupForm.js가 한다
   */
  dateRange: {
    type: Object,
    required: true,
  },
});

const emit = defineEmits(['update', 'remove']);

// 최대 500행이라 행마다 달력을 두지 않고 날짜·시각은 브라우저 기본 입력을 쓴다. 글자로 모양을 맞춰 쓰게 하지 않는다 (test-feedback T-06, 06 F-83)
const COLUMNS = [
  { field: 'date', label: '날짜', type: 'date' },
  { field: 'startTime', label: '시작', type: 'time' },
  { field: 'endTime', label: '종료', type: 'time' },
  { field: 'capacity', label: '정원(건)', type: 'text', inputmode: 'numeric' },
];

// 시안의 칸 이름 (aria-label)
const ARIA_LABEL = {
  date: '날짜',
  startTime: '시작 시각',
  endTime: '종료 시각',
  capacity: '정원',
};

// 날짜, 시작, 종료, 정원, 삭제 버튼 (시안의 칸 비율)
const GRID_CLASS = [
  'grid gap-2',
  'grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_44px]',
].join(' ');

const errorOf = (row) => props.errors[row.id] ?? null;
const isInvalid = (row, field) => Boolean(errorOf(row)?.invalid.includes(field));
const errorId = (row) => `host-slot-${row.id}-error`;

/** 행의 칸 id. 검사에서 틀린 첫 칸에 초점을 줄 때 쓴다 */
const inputId = (row, field) => `host-slot-${row.id}-${field}`;

/** 날짜 칸에만 고를 수 있는 범위를 건다 */
const rangeOf = (field, bound) => (field === 'date' && props.dateRange[bound]) || undefined;

const onInput = (row, field, value) => {
  emit('update', row.id, field, value);
};
</script>

<template>
  <div class="overflow-x-auto p-1">
    <!-- 좁은 화면은 가로로 넘긴다. 브라우저의 날짜·시각 칸("오후 01:00"과 단추)이 잘리지 않는 폭 -->
    <TooltipProvider>
      <div class="flex min-w-[680px] flex-col gap-2.5">
        <div
          aria-hidden="true"
          class="text-[13px] font-semibold text-muted-foreground"
          :class="GRID_CLASS"
        >
          <span
            v-for="column in COLUMNS"
            :key="column.field"
          >{{ column.label }}</span>
          <span />
        </div>
        <template
          v-for="(row, index) in rows"
          :key="row.id"
        >
          <div
            class="items-center"
            :class="GRID_CLASS"
          >
            <Input
              v-for="column in COLUMNS"
              :id="inputId(row, column.field)"
              :key="column.field"
              :model-value="row[column.field]"
              :type="column.type"
              :inputmode="column.inputmode"
              :min="rangeOf(column.field, 'min')"
              :max="rangeOf(column.field, 'max')"
              :aria-label="`${index + 1}번 시간대 ${ARIA_LABEL[column.field]}`"
              :aria-invalid="isInvalid(row, column.field) ? 'true' : undefined"
              :aria-describedby="errorOf(row) ? errorId(row) : undefined"
              class="h-11 px-3 nums"
              @update:model-value="onInput(row, column.field, $event)"
              @click="openPicker"
            />
            <Tooltip>
              <TooltipTrigger as-child>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  :aria-label="`${index + 1}번 시간대 삭제`"
                  class="size-11 text-muted-foreground"
                  @click="emit('remove', row.id)"
                >
                  <AppIcon
                    name="trash"
                    :size="18"
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="left">
                삭제
              </TooltipContent>
            </Tooltip>
          </div>
          <FieldError
            v-if="errorOf(row)"
            :id="errorId(row)"
            class="-mt-0.5"
            :message="errorOf(row).message"
          />
        </template>
      </div>
    </TooltipProvider>
  </div>
</template>
