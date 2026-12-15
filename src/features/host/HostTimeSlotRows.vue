<script setup>
import AppIcon from '@/shared/ui/AppIcon.vue';
import FieldError from '@/shared/ui/FieldError.vue';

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
});

const emit = defineEmits(['update', 'remove']);

// placeholder는 입력 모양 안내다 (시안에 없음, 06-open-questions F-60)
const COLUMNS = [
  { field: 'date', label: '날짜', placeholder: 'YYYY.MM.DD' },
  { field: 'startTime', label: '시작', placeholder: 'HH:MM' },
  { field: 'endTime', label: '종료', placeholder: 'HH:MM' },
  { field: 'capacity', label: '정원(건)', placeholder: '', inputmode: 'numeric' },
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
  'grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_48px]',
].join(' ');

const errorOf = (row) => props.errors[row.id] ?? null;
const isInvalid = (row, field) => Boolean(errorOf(row)?.invalid.includes(field));
const errorId = (row) => `host-slot-${row.id}-error`;

/** 행의 칸 id. 검사에서 틀린 첫 칸에 초점을 줄 때 쓴다 */
const inputId = (row, field) => `host-slot-${row.id}-${field}`;

const onInput = (row, field, event) => {
  emit('update', row.id, field, event.target.value);
};
</script>

<template>
  <div class="overflow-x-auto">
    <div class="flex min-w-[520px] flex-col gap-2.5">
      <div
        aria-hidden="true"
        class="text-[13px] font-semibold text-text-muted"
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
          <input
            v-for="column in COLUMNS"
            :id="inputId(row, column.field)"
            :key="column.field"
            :value="row[column.field]"
            type="text"
            :inputmode="column.inputmode"
            :placeholder="column.placeholder || undefined"
            :aria-label="`${index + 1}번 시간대 ${ARIA_LABEL[column.field]}`"
            :aria-invalid="isInvalid(row, column.field) ? 'true' : undefined"
            :aria-describedby="errorOf(row) ? errorId(row) : undefined"
            class="h-12 w-full min-w-0 rounded-button border bg-surface px-3 text-[15px] text-text
              nums focus-visible:outline-2 focus-visible:-outline-offset-1
              focus-visible:outline-primary-text"
            :class="isInvalid(row, column.field) ? 'border-danger-border' : 'border-border-strong'"
            @input="onInput(row, column.field, $event)"
          >
          <button
            type="button"
            :aria-label="`${index + 1}번 시간대 삭제`"
            class="flex size-12 cursor-pointer items-center justify-center rounded-button border
              border-border bg-surface text-text-sub focus-visible:outline-2
              focus-visible:outline-offset-2 focus-visible:outline-primary-text"
            @click="emit('remove', row.id)"
          >
            <AppIcon
              name="trash"
              :size="18"
            />
          </button>
        </div>
        <FieldError
          v-if="errorOf(row)"
          :id="errorId(row)"
          class="-mt-0.5"
          :message="errorOf(row).message"
        />
      </template>
    </div>
  </div>
</template>
