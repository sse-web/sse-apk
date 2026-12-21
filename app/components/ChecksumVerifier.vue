<script setup lang="ts">
const props = defineProps<{
  expectedSha256: string;
  fileName: string;
}>();

const hashing = ref(false);
const computedHash = ref<string | null>(null);
const selectedFile = ref<string | null>(null);
const errorMsg = ref<string | null>(null);

const isMatch = computed(() => {
  if (!computedHash.value) return null;
  return (
    computedHash.value.toLowerCase() === props.expectedSha256.trim().toLowerCase()
  );
});

async function onFileSelect(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  selectedFile.value = file.name;
  computedHash.value = null;
  errorMsg.value = null;
  hashing.value = true;
  try {
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buf);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    computedHash.value = hex;
  } catch {
    errorMsg.value = "Could not compute SHA-256 in this browser.";
  } finally {
    hashing.value = false;
    input.value = "";
  }
}
</script>

<template>
  <div class="space-y-2.5 rounded-xl border border-default bg-muted/40 p-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-1.5 text-xs font-bold text-highlighted">
        <UIcon name="i-lucide-shield-check" class="size-4 text-primary" />
        <span>Verify Downloaded File (SHA-256)</span>
      </div>
      <label class="cursor-pointer">
        <UButton
          as="span"
          color="neutral"
          variant="outline"
          size="xs"
          :loading="hashing"
          icon="i-lucide-file-check-2"
          :label="hashing ? 'Hashing...' : 'Select File to Verify'"
        />
        <input type="file" class="hidden" @change="onFileSelect" />
      </label>
    </div>

    <div class="truncate font-mono text-[11px] text-muted">
      Expected: {{ expectedSha256 }}
    </div>

    <UAlert
      v-if="errorMsg"
      color="error"
      variant="soft"
      icon="i-lucide-alert-triangle"
      :title="errorMsg"
    />

    <UAlert
      v-else-if="isMatch === true"
      color="success"
      variant="soft"
      icon="i-lucide-check-circle-2"
      :title="`Checksum Verified · ${selectedFile}`"
      :description="`Exact SHA-256 match for ${fileName}.`"
    />

    <UAlert
      v-else-if="isMatch === false"
      color="error"
      variant="soft"
      icon="i-lucide-shield-alert"
      :title="`Checksum Mismatch · ${selectedFile}`"
      :description="`Computed ${computedHash?.slice(0, 16)}... does not match official hash.`"
    />
  </div>
</template>
