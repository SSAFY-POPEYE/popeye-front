<script setup>
import AppHeader from '@/shared/ui/AppHeader.vue';
</script>

<template>
  <AppHeader />
  <main class="mx-auto max-w-[1080px] px-6 pt-10 pb-18">
    <RouterView />
  </main>
</template>
