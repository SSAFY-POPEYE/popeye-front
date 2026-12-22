<script setup>
import BaseButton from './BaseButton.vue';
import EmptyState from './EmptyState.vue';

// 화면 조회(목록, 상세, 마이페이지)가 실패했을 때 (FN-11). 자동으로 다시 조회하지 않는다.
// 시안: ListFailed
defineProps({
  /** 명세 문구는 "불러오지 못했어요". 화면에 맞게 바꿔 넘긴다 */
  title: {
    type: String,
    default: '불러오지 못했어요',
  },
  description: {
    type: String,
    default: '',
  },
  /** 다시 시도를 눌러 조회하는 중 */
  retrying: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['retry']);
</script>

<template>
  <EmptyState
    icon="warning"
    :title="title"
    :description="description"
  >
    <BaseButton
      variant="secondary"
      icon="refresh"
      :busy="retrying"
      @click="emit('retry')"
    >
      다시 시도
    </BaseButton>
  </EmptyState>
</template>
