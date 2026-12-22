<script setup>
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/shared/shadcn/breadcrumb/index.js';

// 상세와 등록 화면의 위치 (shadcn 실험). 앞의 "‹ 팝업 목록" 뒤로 링크를 대신한다.
defineProps({
  /** 위 화면 { label, to } */
  parent: {
    type: Object,
    required: true,
  },
  /** 지금 화면의 이름. 아직 모르면 빈 글자 */
  current: {
    type: String,
    default: '',
  },
});
</script>

<template>
  <Breadcrumb aria-label="위치">
    <BreadcrumbList>
      <BreadcrumbItem>
        <BreadcrumbLink as-child>
          <RouterLink
            :to="parent.to"
            class="inline-flex min-h-11 items-center"
          >
            {{ parent.label }}
          </RouterLink>
        </BreadcrumbLink>
      </BreadcrumbItem>
      <template v-if="current">
        <BreadcrumbSeparator />
        <BreadcrumbItem class="min-w-0">
          <BreadcrumbPage class="truncate">
            {{ current }}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </template>
    </BreadcrumbList>
  </Breadcrumb>
</template>
