<script setup>
import { CheckIcon } from '@lucide/vue';

// 예약까지의 단계. 지금 어디인지 보여주기만 한다. 누를 수 없고, 판단에 쓰지 않는다.
// 대기 화면(features/queue)이 다른 기능 폴더를 불러오지 않게 shared/ui에 둔다.
// 모양은 shadcn Stepper다. 대기와 예약 화면이 받는 양을 줄이려고 Reka UI를 쓰지 않는다.
const props = defineProps({
  /** 지금 단계 1~4. 모두 끝났으면 5 */
  step: {
    type: Number,
    required: true,
  },
});

const STEPS = ['줄 서기', '대기', '예약', '완료'];

const LOOKS = {
  done: { dot: 'bg-info-soft text-link', title: 'text-muted-foreground', line: 'bg-primary/40' },
  now: {
    dot: 'bg-primary text-primary-foreground',
    title: 'font-semibold text-foreground',
    line: 'bg-border',
  },
  next: {
    dot: 'bg-secondary text-muted-foreground',
    title: 'text-muted-foreground',
    line: 'bg-border',
  },
};

const lookOf = (number) => {
  if (number < props.step) return LOOKS.done;
  return number === props.step ? LOOKS.now : LOOKS.next;
};
</script>

<template>
  <ol
    aria-label="예약 단계"
    class="flex w-full items-center gap-1.5 sm:gap-2"
  >
    <li
      v-for="(title, index) in STEPS"
      :key="title"
      :aria-current="index + 1 === step ? 'step' : undefined"
      class="flex flex-1 items-center gap-1.5 last:flex-none sm:gap-2"
    >
      <span
        class="inline-flex size-6 flex-none items-center justify-center rounded-full text-xs
          font-semibold sm:size-7"
        :class="lookOf(index + 1).dot"
      >
        <CheckIcon
          v-if="index + 1 < step"
          class="size-4"
        />
        <template v-else>
          {{ index + 1 }}
        </template>
      </span>
      <span
        class="text-sm font-medium whitespace-nowrap"
        :class="lookOf(index + 1).title"
      >{{ title }}</span>
      <span
        v-if="index < STEPS.length - 1"
        aria-hidden="true"
        class="h-px min-w-1 flex-1"
        :class="lookOf(index + 1).line"
      />
    </li>
  </ol>
</template>
