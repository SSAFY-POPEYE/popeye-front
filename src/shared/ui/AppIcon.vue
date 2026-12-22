<script setup>
import { computed } from 'vue';
import {
  CalendarIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  InfoIcon,
  LoaderCircleIcon,
  MapPinIcon,
  PlusIcon,
  RotateCwIcon,
  SearchIcon,
  TicketIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UsersIcon,
} from '@lucide/vue';

// 이 저장소에서 쓰는 아이콘 이름 → lucide 아이콘. 글자 색(currentColor)을 따른다.
const ICONS = {
  info: InfoIcon,
  warning: TriangleAlertIcon,
  spinner: LoaderCircleIcon,
  refresh: RotateCwIcon,
  check: CheckIcon,
  location: MapPinIcon,
  calendar: CalendarIcon,
  clock: ClockIcon,
  users: UsersIcon,
  ticket: TicketIcon,
  search: SearchIcon,
  'chevron-left': ChevronLeftIcon,
  'chevron-right': ChevronRightIcon,
  plus: PlusIcon,
  trash: Trash2Icon,
};

const props = defineProps({
  name: {
    type: String,
    required: true,
  },
  size: {
    type: Number,
    default: 20,
  },
});

const icon = computed(() => ICONS[props.name] ?? InfoIcon);
</script>

<template>
  <component
    :is="icon"
    aria-hidden="true"
    :style="{ width: `${size}px`, height: `${size}px` }"
    class="flex-none"
    :class="{ 'motion-safe:animate-spin': name === 'spinner' }"
  />
</template>
