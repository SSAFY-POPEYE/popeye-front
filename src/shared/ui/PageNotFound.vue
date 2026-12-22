<script setup>
import ButtonLink from './ButtonLink.vue';
import EmptyState from './EmptyState.vue';
</script>

<template>
  <EmptyState
    icon="search"
    :level="1"
    title="찾을 수 없는 페이지예요"
  >
    <ButtonLink
      :to="{ name: 'popup-list' }"
      variant="secondary"
    >
      팝업 목록으로 이동
    </ButtonLink>
  </EmptyState>
</template>
