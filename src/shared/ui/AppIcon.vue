<script setup>
// 시안에서 쓰는 선 아이콘. 글자 색(currentColor)을 따른다.
defineProps({
  name: {
    type: String,
    required: true,
    validator: (value) => ['info', 'warning', 'spinner', 'refresh', 'check'].includes(value),
  },
  size: {
    type: Number,
    default: 20,
  },
});
</script>

<template>
  <svg
    aria-hidden="true"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    class="flex-none"
    :class="{ 'motion-safe:animate-spin': name === 'spinner' }"
  >
    <template v-if="name === 'info'">
      <circle
        cx="12"
        cy="12"
        r="8.5"
      />
      <path d="M12 11v5M12 7.8v.1" />
    </template>
    <template v-else-if="name === 'warning'">
      <path d="M12 4l9 15.5H3L12 4z" />
      <path d="M12 10v4.5M12 17.2v.1" />
    </template>
    <path
      v-else-if="name === 'spinner'"
      d="M12 3.5a8.5 8.5 0 1 1-8.5 8.5"
    />
    <path
      v-else-if="name === 'check'"
      d="M5 12.5l4.5 4.5L19 7.5"
    />
    <path
      v-else
      d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4"
    />
  </svg>
</template>
