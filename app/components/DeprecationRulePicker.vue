<script setup lang="ts">
import {
  buildVersionPatternOptions,
  normalizeVersionRule,
  versionMatchesDeprecationRule,
} from "../../shared/utils/platforms";

const props = withDefaults(
  defineProps<{
    availableVersions: string[];
    modelValue: string[];
    disabled?: boolean;
    compact?: boolean;
  }>(),
  {
    disabled: false,
    compact: false,
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string[]): void;
}>();

const filterKind = ref<"all" | "major" | "minor" | "exact">("all");
const comboInput = ref("");
const comboOpen = ref(false);

const normalizedSelected = computed(() =>
  props.modelValue.map((r) => normalizeVersionRule(r)).filter(Boolean)
);

const selectedSet = computed(() => new Set(normalizedSelected.value));

const options = computed(() =>
  buildVersionPatternOptions(props.availableVersions)
);

const filteredOptions = computed(() => {
  const q = normalizeVersionRule(comboInput.value);
  return options.value.filter((opt) => {
    if (filterKind.value !== "all" && opt.kind !== filterKind.value) return false;
    if (
      q &&
      !opt.rule.includes(q) &&
      !opt.displayLabel.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });
});

const comboSuggestions = computed(() => {
  const q = normalizeVersionRule(comboInput.value);
  return options.value
    .filter(
      (opt) =>
        !selectedSet.value.has(opt.rule) &&
        (!q ||
          opt.rule.includes(q) ||
          opt.displayLabel.toLowerCase().includes(q))
    )
    .slice(0, 10);
});

const majorCount = computed(
  () => options.value.filter((o) => o.kind === "major").length
);
const minorCount = computed(
  () => options.value.filter((o) => o.kind === "minor").length
);
const exactCount = computed(
  () => options.value.filter((o) => o.kind === "exact").length
);

function addRule(raw: string) {
  if (props.disabled) return;
  const clean = normalizeVersionRule(raw);
  if (!clean) return;
  if (selectedSet.value.has(clean)) {
    comboInput.value = "";
    comboOpen.value = false;
    return;
  }
  emit("update:modelValue", [...props.modelValue, clean]);
  comboInput.value = "";
  comboOpen.value = false;
}

function removeRule(ruleToRemove: string) {
  if (props.disabled) return;
  const norm = normalizeVersionRule(ruleToRemove);
  emit(
    "update:modelValue",
    props.modelValue.filter((r) => normalizeVersionRule(r) !== norm)
  );
}

function toggleRule(rule: string, checked: boolean) {
  if (props.disabled) return;
  const norm = normalizeVersionRule(rule);
  if (checked && !selectedSet.value.has(norm)) {
    addRule(norm);
  } else if (!checked && selectedSet.value.has(norm)) {
    removeRule(norm);
  }
}

function countMatched(rule: string): number {
  return props.availableVersions.filter((v) =>
    versionMatchesDeprecationRule(v, rule)
  ).length;
}

function isCoveredByParent(optRule: string, matchedVersions: string[]): boolean {
  if (selectedSet.value.has(optRule)) return false;
  if (matchedVersions.length === 0) return false;
  return matchedVersions.every((ver) =>
    normalizedSelected.value.some((r) => versionMatchesDeprecationRule(ver, r))
  );
}

function closeComboDelayed() {
  setTimeout(() => {
    comboOpen.value = false;
  }, 160);
}
</script>

<template>
  <div class="space-y-3">
    <!-- Combobox + Quick Add -->
    <div class="relative">
      <div class="flex flex-wrap gap-2">
        <div class="relative min-w-[220px] flex-1">
          <UInput
            v-model="comboInput"
            :disabled="disabled"
            icon="i-lucide-search"
            placeholder="Select or type pattern (e.g. v1.x, v1.1.x, v2.0.1)..."
            class="font-mono text-xs"
            @focus="comboOpen = true"
            @blur="closeComboDelayed"
            @keydown.enter.prevent="addRule(comboInput)"
          />
        </div>

        <UButton
          color="error"
          variant="soft"
          icon="i-lucide-plus"
          label="Add Rule"
          :disabled="disabled || !normalizeVersionRule(comboInput)"
          @click="addRule(comboInput)"
        />
      </div>

      <!-- Combobox Suggestions Dropdown -->
      <div
        v-if="
          comboOpen &&
          (comboSuggestions.length > 0 || normalizeVersionRule(comboInput))
        "
        class="absolute left-0 right-0 z-30 mt-1.5 max-h-56 overflow-y-auto rounded-2xl border border-default bg-elevated p-1.5 shadow-xl"
      >
        <button
          v-if="
            normalizeVersionRule(comboInput) &&
            !selectedSet.has(normalizeVersionRule(comboInput))
          "
          type="button"
          class="mb-1 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-error/30 bg-error/10 px-3 py-2 text-left text-xs font-bold text-error transition hover:bg-error/15"
          @mousedown.prevent="addRule(comboInput)"
        >
          <span class="flex items-center gap-1.5 font-mono">
            <UIcon name="i-lucide-plus" class="size-3.5" />
            Deprecate pattern &quot;v{{ normalizeVersionRule(comboInput) }}&quot;
          </span>
          <span class="text-[10px] opacity-80">Custom rule</span>
        </button>

        <button
          v-for="opt in comboSuggestions"
          :key="opt.rule"
          type="button"
          class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition hover:bg-error/10"
          @mousedown.prevent="addRule(opt.rule)"
        >
          <span class="flex items-center gap-2">
            <span class="font-mono font-bold text-highlighted">
              {{ opt.displayLabel }}
            </span>
            <UBadge
              :color="
                opt.kind === 'major'
                  ? 'error'
                  : opt.kind === 'minor'
                    ? 'warning'
                    : 'neutral'
              "
              variant="subtle"
              size="xs"
              :label="
                opt.kind === 'major'
                  ? 'Major branch'
                  : opt.kind === 'minor'
                    ? 'Minor branch'
                    : 'Exact'
              "
            />
          </span>
          <span class="text-[10px] font-semibold text-muted">
            {{ opt.matchedVersions.length }} release{{
              opt.matchedVersions.length === 1 ? "" : "s"
            }}
          </span>
        </button>
      </div>
    </div>

    <!-- Active Rules Chips -->
    <div v-if="normalizedSelected.length > 0" class="flex flex-wrap items-center gap-1.5">
      <span class="text-[10px] font-bold uppercase tracking-wider text-muted">
        Active Blocks ({{ normalizedSelected.length }}):
      </span>
      <UBadge
        v-for="rule in normalizedSelected"
        :key="rule"
        color="error"
        variant="subtle"
        size="md"
        class="inline-flex items-center gap-1 font-mono font-bold"
      >
        <UIcon name="i-lucide-ban" class="size-3" />
        <span>v{{ rule }}</span>
        <span v-if="availableVersions.length > 0" class="text-[10px] opacity-75">
          ({{ countMatched(rule) }})
        </span>
        <button
          type="button"
          :disabled="disabled"
          class="ml-0.5 inline-flex cursor-pointer items-center rounded-full p-0.5 hover:bg-error/20 disabled:opacity-40"
          :aria-label="`Remove v${rule}`"
          @click="removeRule(rule)"
        >
          <UIcon name="i-lucide-x" class="size-3" />
        </button>
      </UBadge>
    </div>

    <!-- Filter Tabs + Checkbox Grid -->
    <div v-if="options.length > 0" class="space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap gap-1">
          <UButton
            v-for="tab in [
              { id: 'all', label: `All (${options.length})` },
              { id: 'major', label: `Major v1.x (${majorCount})` },
              { id: 'minor', label: `Minor v1.1.x (${minorCount})` },
              { id: 'exact', label: `Exact (${exactCount})` },
            ] as const"
            :key="tab.id"
            size="xs"
            :color="filterKind === tab.id ? 'primary' : 'neutral'"
            :variant="filterKind === tab.id ? 'soft' : 'outline'"
            :label="tab.label"
            @click="filterKind = tab.id"
          />
        </div>
        <span class="text-[11px] text-muted">
          Check any branch or version to block downloads
        </span>
      </div>

      <div
        :class="[
          'grid grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3',
          compact ? 'max-h-48' : 'max-h-60',
        ]"
      >
        <div
          v-for="opt in filteredOptions"
          :key="opt.rule"
          :class="[
            'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition',
            selectedSet.has(opt.rule)
              ? 'border-error/50 bg-error/10'
              : isCoveredByParent(opt.rule, opt.matchedVersions)
                ? 'border-error/25 bg-muted/50 opacity-85'
                : 'border-default bg-elevated hover:border-error/40',
          ]"
        >
          <UCheckbox
            :model-value="selectedSet.has(opt.rule)"
            :disabled="disabled"
            color="error"
            :label="opt.displayLabel"
            :ui="{ label: 'font-mono text-xs font-extrabold' }"
            @update:model-value="(val) => toggleRule(opt.rule, Boolean(val))"
          />

          <UBadge
            v-if="isCoveredByParent(opt.rule, opt.matchedVersions)"
            color="error"
            variant="soft"
            size="xs"
            icon="i-lucide-check"
            label="covered"
          />
          <span v-else class="shrink-0 text-[10px] font-semibold text-muted">
            {{
              opt.kind === "exact"
                ? "exact"
                : `${opt.matchedVersions.length} rel`
            }}
          </span>
        </div>
      </div>
    </div>

    <p v-else class="text-xs text-muted">
      Type any pattern above (e.g. <code>v1.x</code>, <code>v1.1.x</code>, or
      <code>1.0.0</code>) and click <strong>Add Rule</strong>, or test GitHub
      Live Sync to populate version checkboxes automatically.
    </p>
  </div>
</template>
