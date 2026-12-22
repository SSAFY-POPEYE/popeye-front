<template>
  <section class="py-12 text-center">
    <h1 class="text-[32px] leading-[1.25] font-bold tracking-[-0.02em]">
      찾을 수 없는 페이지예요
    </h1>
    <RouterLink
      :to="{ name: 'popup-list' }"
      class="mt-6 inline-flex min-h-11 items-center text-primary-text hover:text-primary-text-hover"
    >
      팝업 목록으로 이동
    </RouterLink>
  </section>
</template>
