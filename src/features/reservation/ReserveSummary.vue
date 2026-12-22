<script setup>
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/shared/shadcn/card/index.js';
import { Separator } from '@/shared/shadcn/separator/index.js';
import BaseButton from '@/shared/ui/BaseButton.vue';

// 예약 요약 카드 (FN-08, 시안 Reserve, ReserveLastMinute, ReserveSubmitting).
// 인원은 고르지 않고 팝업에 정해진 최대 동반 인원을 안내한다 (B-5).
// 예약하기를 누르는 순간 부모가 busy를 켠다 (CLAUDE.md 규칙 2).
// 예약 진행 안내와 실패 문구는 이 카드에 끼우지 않고 부모가 화면 아래에 띄운다. 버튼이 밀리지 않게 (F-81).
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
});

const emit = defineEmits(['reserve']);
</script>

<template>
  <Card
    role="complementary"
    class="gap-5"
  >
    <CardHeader v-if="name || location">
      <CardTitle
        v-if="name"
        class="text-lg font-semibold"
      >
        <h2>{{ name }}</h2>
      </CardTitle>
      <CardDescription v-if="location">
        {{ location }}
      </CardDescription>
    </CardHeader>

    <CardContent class="flex flex-col gap-5">
      <Separator />
      <dl class="flex flex-col gap-4">
        <div class="flex flex-col gap-1">
          <dt class="text-[13px] text-muted-foreground">
            방문 시간대
          </dt>
          <dd
            class="text-[17px] font-bold nums"
            :class="{ 'text-muted-foreground': !visitText }"
          >
            {{ visitText || '시간대를 골라 주세요' }}
          </dd>
        </div>
        <div
          v-if="maxCompanions !== null"
          class="flex flex-col gap-1"
        >
          <dt class="text-[13px] text-muted-foreground">
            동반 인원
          </dt>
          <dd class="text-[15px]">
            최대 {{ maxCompanions }}명까지 함께 올 수 있어요. 인원은 따로 고르지 않아요.
          </dd>
        </div>
      </dl>
    </CardContent>

    <CardFooter>
      <BaseButton
        block
        :busy="busy"
        busy-text="예약하고 있어요"
        :disabled="disabled"
        @click="emit('reserve')"
      >
        예약하기
      </BaseButton>
    </CardFooter>
  </Card>
</template>
