<script setup>
// 시안에서 쓰는 선 아이콘. 글자 색(currentColor)을 따른다.
defineProps({
  name: {
    type: String,
    required: true,
    validator: (value) => [
      'info',
      'warning',
      'spinner',
      'refresh',
      'check',
      'location',
      'calendar',
      'clock',
      'users',
      'ticket',
      'search',
      'chevron-left',
      'chevron-right',
      'plus',
      'trash',
    ].includes(value),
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
    <template v-else-if="name === 'location'">
      <path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z" />
      <circle
        cx="12"
        cy="10.5"
        r="2.3"
      />
    </template>
    <template v-else-if="name === 'calendar'">
      <rect
        x="3.5"
        y="5"
        width="17"
        height="15.5"
        rx="2"
      />
      <path d="M3.5 9.5h17M8 3v4M16 3v4" />
    </template>
    <template v-else-if="name === 'clock'">
      <circle
        cx="12"
        cy="12"
        r="8.5"
      />
      <path d="M12 7.5V12l3 2" />
    </template>
    <template v-else-if="name === 'users'">
      <circle
        cx="9"
        cy="8.5"
        r="3.2"
      />
      <path d="M3 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5M16 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.8c1.9.6 3.1 2.2 3.5 4.7" />
    </template>
    <template v-else-if="name === 'ticket'">
      <path
        d="M4 8.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1.6a1.9 1.9 0 0 0 0 3.8v1.6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1.6a1.9 1.9 0 0 0 0-3.8V8.5z"
      />
      <path d="M14 7.5v9" />
    </template>
    <template v-else-if="name === 'search'">
      <circle
        cx="11"
        cy="11"
        r="6.5"
      />
      <path d="M16 16l4 4" />
    </template>
    <path
      v-else-if="name === 'chevron-left'"
      d="M14.5 6l-6 6 6 6"
    />
    <path
      v-else-if="name === 'chevron-right'"
      d="M9.5 6l6 6-6 6"
    />
    <path
      v-else-if="name === 'plus'"
      d="M12 5v14M5 12h14"
    />
    <path
      v-else-if="name === 'trash'"
      d="M5 7h14M9.5 7V5h5v2M7 7l.8 12h8.4L17 7"
    />
    <path
      v-else
      d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4"
    />
  </svg>
</template>
