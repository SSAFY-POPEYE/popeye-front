<script setup>
import { FieldError as ShadcnFieldError } from '@/shared/shadcn/field/index.js';
import AppIcon from './AppIcon.vue';

// 입력 칸 아래의 오류 문구 (docs/05-design.md 3절, 시안 SignupError).
// 서버가 준 fieldErrors의 reason도 그대로 보여준다. 입력 칸의 aria-describedby가 이 id를 가리킨다.
// 여러 칸이 한꺼번에 틀릴 수 있어 shadcn의 role="alert"는 지운다. 초점이 간 칸의 문구만 읽힌다.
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
  <ShadcnFieldError
    :id="id"
    :role="undefined"
    class="flex items-center gap-1.5 text-[13px] font-medium"
  >
    <AppIcon
      name="warning"
      :size="14"
    />
    <span>{{ message }}</span>
  </ShadcnFieldError>
</template>
