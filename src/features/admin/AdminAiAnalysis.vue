<script setup>
// FN-15 리포트 상세의 AI 해석 (docs/02-screens.md "AI의 답 형식").
// AI가 쓴 글은 모두 텍스트로만 넣는다. v-html을 쓰지 않는다 (CLAUDE.md 규칙 13).
// 모양은 부모가 adminReportFormat.js의 isValidAnalysis로 확인한 뒤에만 넘긴다.

defineProps({
  /** 임시 계약 ADMIN-03의 ai (AiAnalysis) */
  analysis: {
    type: Object,
    required: true,
  },
});

const SUB_TITLE_CLASS = 'text-base font-bold';
const TEXT_CLASS = 'text-[15px] leading-relaxed whitespace-pre-line';
</script>

<template>
  <div class="flex flex-col gap-6">
    <section class="flex flex-col gap-2">
      <h3 :class="SUB_TITLE_CLASS">
        요약
      </h3>
      <p :class="TEXT_CLASS">
        {{ analysis.summary }}
      </p>
    </section>

    <section class="flex flex-col gap-2">
      <h3 :class="SUB_TITLE_CLASS">
        구간별 상황
      </h3>
      <ol class="flex flex-col gap-2.5">
        <li
          v-for="(phase, index) in analysis.phases"
          :key="`${phase.from}-${index}`"
          class="flex flex-col gap-0.5 sm:flex-row sm:gap-4"
        >
          <span class="flex-none text-sm font-semibold text-text-muted nums sm:w-[160px]">
            {{ phase.from }}–{{ phase.to }}
          </span>
          <span :class="TEXT_CLASS">{{ phase.situation }}</span>
        </li>
      </ol>
    </section>

    <section class="flex flex-col gap-2">
      <h3 :class="SUB_TITLE_CLASS">
        병목
      </h3>
      <p :class="TEXT_CLASS">
        {{ analysis.bottleneck.where }}
      </p>
      <ul class="flex list-disc flex-col gap-1 pl-5">
        <li
          v-for="(evidence, index) in analysis.bottleneck.evidence"
          :key="index"
          :class="TEXT_CLASS"
        >
          {{ evidence }}
        </li>
      </ul>
    </section>

    <section class="flex flex-col gap-2">
      <h3 :class="SUB_TITLE_CLASS">
        다음에 할 일
      </h3>
      <ul class="flex list-disc flex-col gap-1 pl-5">
        <li
          v-for="(action, index) in analysis.nextActions"
          :key="index"
          :class="TEXT_CLASS"
        >
          {{ action }}
        </li>
      </ul>
    </section>
  </div>
</template>
