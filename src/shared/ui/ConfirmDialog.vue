<script setup>
import { onMounted, ref, useId } from 'vue';
import AppIcon from './AppIcon.vue';

// 확인 창의 틀. 모양은 shadcn AlertDialog이고 동작은 브라우저의 <dialog>다. 머리말이 쓰는 창이라 모든 화면이
// 받으므로 Reka UI를 쓰지 않는다 (docs/plans/2026-12-22-bundle-size.md).
// 부모가 v-if로 띄우고 치운다. showModal()이 뒤 화면을 막고, autofocus가 있는 버튼에 처음 초점을 둔다.
// dismissible이면 Esc, 덮개 바깥, 슬롯의 close()로 닫히고 dismiss를 알린다. 초점은 브라우저가 열기 전 자리로
// 돌려준다. 부모가 바로 치우면 초점을 옮기지 않아, 이어서 뜨는 창(만료 창)의 초점을 빼앗지 않는다.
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

const id = useId();
const dialog = ref(null);

const close = () => {
  dialog.value.close();
};

const onCancel = (event) => {
  if (!props.dismissible) event.preventDefault();
};

const onClose = () => {
  if (props.dismissible) {
    emit('dismiss');
    return;
  }
  // 크롬은 Esc를 두 번 누르면 cancel을 막아도 닫는다. 버튼으로만 끝나는 창은 다시 연다
  dialog.value?.showModal();
};

const onBackdropClick = (event) => {
  if (props.dismissible && event.target === event.currentTarget) close();
};

onMounted(() => {
  dialog.value.showModal();
});
</script>

<template>
  <dialog
    ref="dialog"
    role="alertdialog"
    :aria-labelledby="`${id}-title`"
    :aria-describedby="`${id}-description`"
    class="m-auto w-full max-w-[calc(100%-2rem)] rounded-xl bg-popover text-popover-foreground ring-1
      ring-foreground/10 outline-none backdrop:bg-black/10 backdrop:backdrop-blur-xs sm:max-w-md"
    @cancel="onCancel"
    @close="onClose"
    @click="onBackdropClick"
  >
    <div class="grid gap-6 p-6">
      <div
        class="grid justify-items-center gap-x-6 gap-y-1.5 text-center sm:grid-cols-[auto_1fr]
          sm:grid-rows-[auto_1fr] sm:items-start sm:justify-items-start sm:text-left"
      >
        <div
          class="mb-2 flex size-12 items-center justify-center rounded-full sm:row-span-2"
          :class="TONES[tone]"
        >
          <AppIcon
            :name="icon"
            :size="24"
          />
        </div>
        <h2
          :id="`${id}-title`"
          class="text-xl font-semibold"
        >
          {{ title }}
        </h2>
        <p
          :id="`${id}-description`"
          class="text-[15px] text-balance text-muted-foreground md:text-pretty"
        >
          {{ description }}
        </p>
      </div>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <slot :close="close" />
      </div>
    </div>
  </dialog>
</template>
