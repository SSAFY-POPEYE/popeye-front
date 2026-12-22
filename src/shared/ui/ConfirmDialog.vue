<script setup>
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@/shared/shadcn/alert-dialog/index.js';
import AppIcon from './AppIcon.vue';

// 확인 창의 틀 (shadcn AlertDialog). 부모가 v-if로 띄우고 치운다. 뒤 화면 막기와 초점 가두기는
// Reka UI가 한다. 처음 초점은 기본 슬롯에 넣은 AlertDialogCancel이 받는다.
// dismissible이면 Esc와 덮개 바깥을 눌렀을 때 dismiss를 알린다. 아니면 버튼으로만 끝난다.
// 닫힌 뒤의 초점은 여기서 옮기지 않는다. 부모마다 돌려줄 곳이 다르고, 만료 창이 이어서 뜰 때는
// 그 창의 초점을 빼앗으면 안 된다.
const props = defineProps({
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    required: true,
  },
  /** AppIcon의 name */
  icon: {
    type: String,
    default: 'warning',
  },
  tone: {
    type: String,
    default: 'warning',
    validator: (value) => ['warning', 'danger'].includes(value),
  },
  dismissible: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['dismiss']);

const TONES = {
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-destructive-soft text-destructive',
};

const dismiss = () => {
  if (props.dismissible) emit('dismiss');
};

const onOpenChange = (open) => {
  if (!open) dismiss();
};

const onEscape = (event) => {
  if (!props.dismissible) event.preventDefault();
};
</script>

<template>
  <AlertDialog
    open
    @update:open="onOpenChange"
  >
    <AlertDialogContent
      class="max-w-[calc(100%-2rem)]! sm:max-w-md!"
      @escape-key-down="onEscape"
      @pointer-down-outside="dismiss"
      @close-auto-focus.prevent
    >
      <AlertDialogHeader class="sm:grid-cols-[auto_1fr]">
        <AlertDialogMedia
          class="size-12 rounded-full"
          :class="TONES[tone]"
        >
          <AppIcon
            :name="icon"
            :size="24"
          />
        </AlertDialogMedia>
        <AlertDialogTitle class="text-xl font-semibold">
          {{ title }}
        </AlertDialogTitle>
        <AlertDialogDescription class="text-[15px]">
          {{ description }}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <slot />
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
