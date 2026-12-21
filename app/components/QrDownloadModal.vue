<script setup lang="ts">
import QRCode from "qrcode";

const props = defineProps<{
  open: boolean;
  appName: string;
  fileName: string;
  downloadUrl: string;
}>();

const emit = defineEmits<{
  (e: "update:open", value: boolean): void;
}>();

const canvasRef = ref<HTMLCanvasElement | null>(null);
const copied = ref(false);
const toast = useToast();

const isOpen = computed({
  get: () => props.open,
  set: (v: boolean) => emit("update:open", v),
});

async function renderQr() {
  await nextTick();
  if (!canvasRef.value || !props.downloadUrl) return;
  try {
    await QRCode.toCanvas(canvasRef.value, props.downloadUrl, {
      width: 220,
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    });
  } catch {
    /* ignore */
  }
}

watch(
  () => [props.open, props.downloadUrl],
  ([open]) => {
    if (open) void renderQr();
  },
  { immediate: true }
);

async function copyUrl() {
  try {
    await navigator.clipboard.writeText(props.downloadUrl);
    copied.value = true;
    toast.add({
      title: "Link copied",
      description: "Direct download URL copied to clipboard.",
      color: "success",
      icon: "i-lucide-check",
    });
    setTimeout(() => {
      copied.value = false;
    }, 1800);
  } catch {
    /* ignore */
  }
}
</script>

<template>
  <UModal
    v-model:open="isOpen"
    :title="`Scan to Download · ${appName}`"
    :description="fileName"
  >
    <template #body>
      <div class="flex flex-col items-center gap-4 py-2">
        <div class="rounded-2xl border border-default bg-white p-3 shadow-sm">
          <canvas ref="canvasRef" class="block h-[220px] w-[220px]" />
        </div>

        <p class="text-center text-xs text-muted">
          Point your phone camera at this QR code to open the verified SSE APK
          download link directly on your device.
        </p>

        <div class="flex w-full items-center gap-2">
          <UInput
            :model-value="downloadUrl"
            readonly
            size="sm"
            class="flex-1 font-mono text-xs"
          />
          <UButton
            :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
            :label="copied ? 'Copied' : 'Copy'"
            color="primary"
            variant="soft"
            size="sm"
            @click="copyUrl"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
