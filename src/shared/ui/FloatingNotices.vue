<script setup>
import {
  onBeforeUnmount,
  onMounted,
  ref,
} from 'vue';
import NoticeBand from './NoticeBand.vue';

// 화면 아래에 떠 있는 안내 (docs/05-design.md 3절, 06-open-questions F-81). 예약·대기 화면이 쓴다.
// 보던 내용 위에 얹어 아무것도 밀지 않는다. 안내가 끼어들면 버튼이 밀려 잘못 누르게 된다 (test-feedback
// T-01~T-03). 안내를 누르면 아래에 깔린 버튼이 눌리지 않고, 안내가 없는 빈 곳은 아래가 눌린다.
// 맨 아래 버튼을 가린 채로 못 내리는 일이 없게, 안내가 있는 동안 문서 끝에 안내 높이만큼 빈 자리를 둔다.
// 문서 맨 끝이라 위의 내용은 밀리지 않는다.
defineProps({
  /** 위에서 아래로 쌓을 안내. { id, tone, title, description }. id가 같으면 같은 자리에서 내용만 바뀐다 */
  notices: {
    type: Array,
    required: true,
  },
});

const stack = ref(null);
const stackHeight = ref(0);

const measure = () => {
  stackHeight.value = stack.value?.offsetHeight ?? 0;
};
const observer = new ResizeObserver(measure);

onMounted(() => {
  observer.observe(stack.value);
});
onBeforeUnmount(() => {
  observer.disconnect();
});
</script>

<template>
  <div
    v-if="notices.length > 0"
    aria-hidden="true"
    class="shrink-0"
    :style="{ height: `${stackHeight}px` }"
  />
  <div
    ref="stack"
    class="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2 px-4
      pb-[calc(16px+env(safe-area-inset-bottom))]"
  >
    <div
      v-for="notice in notices"
      :key="notice.id"
      class="pointer-events-auto w-full max-w-[480px] rounded-item shadow-lg"
    >
      <NoticeBand
        :tone="notice.tone"
        :title="notice.title"
        :description="notice.description"
      />
    </div>
  </div>
</template>
