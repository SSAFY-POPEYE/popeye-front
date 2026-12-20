<script setup>
import AppHeader from '@/shared/ui/AppHeader.vue';
import CrashNotice from '@/shared/ui/CrashNotice.vue';
import { crashState } from './errorReporting.js';

const reload = () => {
  window.location.reload();
};
</script>

<template>
  <AppHeader />
  <main class="mx-auto max-w-[1080px] px-6 pt-10 pb-18">
    <!-- 화면을 그릴 수 없으면 화면 대신, 다음 화면 파일을 받지 못했으면 보던 화면 위에 안내 -->
    <CrashNotice
      v-if="crashState"
      class="mb-7"
      @reload="reload"
    />
    <RouterView v-if="crashState !== 'render'" />
  </main>
</template>
