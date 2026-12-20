<script setup>
import AppIcon from './AppIcon.vue';

// 입력 칸 아래의 오류 문구 (docs/05-design.md 3절, 시안 SignupError).
// 서버가 준 fieldErrors의 reason도 그대로 보여준다. 입력 칸의 aria-describedby가 이 id를 가리킨다.
defineProps({
  id: {
    type: String,
    required: true,
  },
  message: {
    type: String,
    required: true,
  },
});
</script>

<template>
  <p
    :id="id"
    class="flex items-center gap-1.5 text-[13px] font-medium text-danger-text"
  >
    <AppIcon
      name="warning"
      :size="14"
    />
    <span>{{ message }}</span>
  </p>
</template>
