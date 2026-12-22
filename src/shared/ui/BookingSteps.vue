<script setup>
import { CheckIcon } from '@lucide/vue';
import {
  Stepper,
  StepperIndicator,
  StepperItem,
  StepperSeparator,
  StepperTitle,
} from '@/shared/shadcn/stepper/index.js';

// 예약까지의 단계 (shadcn 실험). 지금 어디인지 보여주기만 한다. 누를 수 없고, 판단에 쓰지 않는다.
// 대기 화면(features/queue)이 다른 기능 폴더를 불러오지 않게 shared/ui에 둔다.
defineProps({
  /** 지금 단계 1~4. 모두 끝났으면 5 */
  step: {
    type: Number,
    required: true,
  },
});

const STEPS = ['줄 서기', '대기', '예약', '완료'];
</script>

<template>
  <Stepper
    :model-value="step"
    :linear="false"
    aria-label="예약 단계"
    class="w-full items-center gap-1.5 sm:gap-2"
  >
    <StepperItem
      v-for="(title, index) in STEPS"
      :key="title"
      :step="index + 1"
      :completed="index + 1 < step"
      :aria-current="index + 1 === step ? 'step' : undefined"
      class="gap-1.5 last:flex-none sm:gap-2"
      :class="index < STEPS.length - 1 ? 'flex-1' : ''"
    >
      <StepperIndicator
        class="size-6 flex-none sm:size-7 bg-secondary text-xs font-semibold text-muted-foreground
          group-data-[state=completed]:bg-info-soft group-data-[state=completed]:text-link"
      >
        <CheckIcon
          v-if="index + 1 < step"
          class="size-4"
        />
        <template v-else>
          {{ index + 1 }}
        </template>
      </StepperIndicator>
      <StepperTitle
        class="text-sm font-medium text-muted-foreground group-data-[state=active]:font-semibold
          group-data-[state=active]:text-foreground"
      >
        {{ title }}
      </StepperTitle>
      <StepperSeparator
        v-if="index < STEPS.length - 1"
        class="h-px min-w-1 flex-1 bg-border group-data-[state=completed]:bg-primary/40"
      />
    </StepperItem>
  </Stepper>
</template>
