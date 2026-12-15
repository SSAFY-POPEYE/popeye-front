<script setup>
import BaseButton from '@/shared/ui/BaseButton.vue';
import NoticeBand from '@/shared/ui/NoticeBand.vue';

// 예약 요약 카드 (FN-08, 시안 Reserve, ReserveLastMinute, ReserveSubmitting).
// 인원은 고르지 않고 팝업에 정해진 최대 동반 인원을 안내한다 (B-5).
// 예약하기를 누르는 순간 부모가 busy를 켠다 (CLAUDE.md 규칙 2).
defineProps({
  /** 팝업 이름 (API-04). 받지 못했으면 빈 글자 */
  name: {
    type: String,
    default: '',
  },
  /** 장소 (API-04). 받지 못했으면 빈 글자 */
  location: {
    type: String,
    default: '',
  },
  /** 고른 방문 날짜와 시간대. 고르기 전이면 빈 글자 */
  visitText: {
    type: String,
    default: '',
  },
  /** 최대 동반 인원 (API-11). 모르면 null */
  maxCompanions: {
    type: Number,
    default: null,
  },
  /** 예약하는 중 */
  busy: {
    type: Boolean,
    default: false,
  },
  /** 시간대를 고르지 않았거나 시간이 끝나 누를 수 없다 */
  disabled: {
    type: Boolean,
    default: false,
  },
  /** 다시 보내거나 결과를 확인하는 중의 안내 ({ tone, title, description }) */
  notice: {
    type: Object,
    default: null,
  },
  /** 다시 보내지 않는 실패의 문구 */
  message: {
    type: String,
    default: '',
  },
});

const emit = defineEmits(['reserve']);
</script>

<template>
  <aside class="flex flex-col gap-[18px] rounded-card border border-border bg-surface p-7">
    <div
      v-if="name || location"
      class="flex flex-col gap-1"
    >
      <h2
        v-if="name"
        class="text-xl leading-[1.35] font-bold tracking-[-0.01em]"
      >
        {{ name }}
      </h2>
      <p
        v-if="location"
        class="text-sm text-text-sub"
      >
        {{ location }}
      </p>
    </div>

    <dl class="flex flex-col gap-3.5 border-y border-border py-[18px]">
      <div class="flex flex-col gap-0.5">
        <dt class="text-[13px] text-text-muted">
          방문 시간대
        </dt>
        <dd
          class="text-[17px] font-bold nums"
          :class="visitText ? 'text-text' : 'text-text-muted'"
        >
          {{ visitText || '시간대를 골라 주세요' }}
        </dd>
      </div>
      <div
        v-if="maxCompanions !== null"
        class="flex flex-col gap-0.5"
      >
        <dt class="text-[13px] text-text-muted">
          동반 인원
        </dt>
        <dd class="text-[15px]">
          최대 {{ maxCompanions }}명까지 함께 올 수 있어요. 인원은 따로 고르지 않아요.
        </dd>
      </div>
    </dl>

    <NoticeBand
      v-if="notice"
      :tone="notice.tone"
      :title="notice.title"
      :description="notice.description"
    />
    <NoticeBand
      v-else-if="message"
      tone="error"
      :title="message"
    />

    <BaseButton
      block
      :busy="busy"
      busy-text="예약하고 있어요"
      :disabled="disabled"
      @click="emit('reserve')"
    >
      예약하기
    </BaseButton>
  </aside>
</template>
