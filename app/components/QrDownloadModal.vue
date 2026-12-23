<script setup lang="ts">
import QRCode from "qrcode";

const props = defineProps<{
  open: boolean;
  appName: string;
  fileName: string;
  version?: string;
  downloadUrl?: string;
  downloadPath?: string;
}>();

const emit = defineEmits<{
  (e: "update:open", value: boolean): void;
}>();

const qrDataUrl = ref<string>("");
const qrError = ref<string>("");
const generating = ref(false);
const copied = ref(false);
const toast = useToast();

const isOpen = computed({
  get: () => props.open,
  set: (v: boolean) => emit("update:open", v),
});

const resolvedUrl = computed(() => {
  const raw = (props.downloadUrl || props.downloadPath || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  const origin = import.meta.client
    ? window.location.origin
    : "https://sse-stores.vercel.app";
  return `${origin}${raw.startsWith("/") ? "" : "/"}${raw}`;
});

async function renderQr() {
  const target = resolvedUrl.value;
  if (!target) {
    qrDataUrl.value = "";
    qrError.value = "Download URL is unavailable.";
    return;
  }
  generating.value = true;
  qrError.value = "";
  try {
    qrDataUrl.value = await QRCode.toDataURL(target, {
      width: 260,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    });
  } catch (err: unknown) {
    qrDataUrl.value = "";
    qrError.value =
      err instanceof Error ? err.message : "Could not generate QR code.";
  } finally {
    generating.value = false;
  }
}

watch(
  () => [props.open, resolvedUrl.value],
  ([open]) => {
    if (open) void renderQr();
  },
  { immediate: true }
);

async function copyUrl() {
  if (!resolvedUrl.value) return;
  try {
    await navigator.clipboard.writeText(resolvedUrl.value);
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
    :description="version ? `v${version} · ${fileName}` : fileName"
  >
    <template #body>
      <div class="flex flex-col items-center gap-4 py-2">
        <div
          class="flex h-[244px] w-[244px] items-center justify-center rounded-2xl border border-default bg-white p-3 shadow-sm"
        >
          <UIcon
            v-if="generating"
            name="i-lucide-loader-2"
            class="size-8 animate-spin text-emerald-600"
          />
          <img
            v-else-if="qrDataUrl"
            :src="qrDataUrl"
            :alt="`QR code for ${appName} ${fileName}`"
            class="block h-[220px] w-[220px] rounded-lg"
          />
          <div
            v-else
            class="px-3 text-center text-xs text-red-600"
          >
            {{ qrError || "Unable to render QR code." }}
          </div>
        </div>

        <p class="text-center text-xs text-muted">
          Point your phone camera at this QR code to download directly on your device.
        </p>

        <div class="flex w-full items-center gap-2">
          <UInput
            :model-value="resolvedUrl"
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
