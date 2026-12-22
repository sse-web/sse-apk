<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    content: string;
    emptyText?: string;
  }>(),
  {
    emptyText: "No release notes provided.",
  }
);

const colorMode = useColorMode();
const highlightedHtml = ref<Record<number, string>>({});
const copiedIdx = ref<number | null>(null);

interface MdBlock {
  type: "code" | "heading" | "list" | "olist" | "paragraph" | "quote";
  lang?: string;
  text?: string;
  level?: number;
  items?: string[];
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderInline(raw: string): string {
  let out = escapeHtml(raw);
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer" class="font-semibold text-primary underline underline-offset-2 break-all [overflow-wrap:anywhere]">$1</a>'
  );
  out = out.replace(
    /`([^`]+)`/g,
    '<code class="inline rounded bg-accented/70 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-highlighted break-all [overflow-wrap:anywhere] whitespace-normal">$1</code>'
  );
  out = out.replace(
    /\*\*([^*]+)\*\*/g,
    '<strong class="font-extrabold text-highlighted">$1</strong>'
  );
  out = out.replace(/\*([^*]+)\*/g, '<em class="italic">$1</em>');
  return out;
}

const blocks = computed<MdBlock[]>(() => {
  const src = (props.content || "").replace(/\r\n/g, "\n").trim();
  if (!src) return [];
  const lines = src.split("\n");
  const out: MdBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim().toLowerCase() || "text";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      out.push({ type: "code", lang, text: codeLines.join("\n") });
      continue;
    }

    const hMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (hMatch) {
      out.push({ type: "heading", level: hMatch[1].length, text: hMatch[2] });
      i++;
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ""));
        i++;
      }
      out.push({ type: "list", items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      out.push({ type: "olist", items });
      continue;
    }

    if (trimmed.startsWith("> ")) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        qLines.push(lines[i].trim().slice(2));
        i++;
      }
      out.push({ type: "quote", text: qLines.join(" ") });
      continue;
    }

    if (!trimmed || /^[-*_]{3,}$/.test(trimmed)) {
      i++;
      continue;
    }

    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith("> ")
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    out.push({ type: "paragraph", text: pLines.join(" ") });
  }

  return out;
});

async function highlightCodes() {
  if (!import.meta.client) return;
  const codeBlocks = blocks.value
    .map((b, idx) => ({ b, idx }))
    .filter((x) => x.b.type === "code" && x.b.text);
  if (codeBlocks.length === 0) return;

  try {
    const { codeToHtml } = await import("shiki");
    const theme = colorMode.value === "dark" ? "night-owl" : "one-light";
    const next: Record<number, string> = {};
    for (const { b, idx } of codeBlocks) {
      try {
        next[idx] = await codeToHtml(b.text || "", {
          lang: b.lang || "text",
          theme,
        });
      } catch {
        next[idx] = await codeToHtml(b.text || "", {
          lang: "text",
          theme,
        });
      }
    }
    highlightedHtml.value = next;
  } catch {
    /* fallback to plain pre */
  }
}

watch(
  () => [props.content, colorMode.value],
  () => {
    void highlightCodes();
  },
  { immediate: true }
);

async function copyCode(text: string, idx: number) {
  try {
    await navigator.clipboard.writeText(text);
    copiedIdx.value = idx;
    setTimeout(() => {
      if (copiedIdx.value === idx) copiedIdx.value = null;
    }, 1500);
  } catch {
    /* ignore */
  }
}
</script>

<template>
  <div v-if="blocks.length === 0" class="text-xs italic text-muted">
    {{ emptyText }}
  </div>

  <div
    v-else
    class="min-w-0 max-w-full overflow-hidden space-y-3 text-xs leading-relaxed text-default sm:text-[13px] break-words [overflow-wrap:anywhere]"
  >
    <template v-for="(block, idx) in blocks" :key="idx">
      <h3
        v-if="block.type === 'heading'"
        :class="[
          'font-extrabold tracking-tight text-highlighted break-words [overflow-wrap:anywhere]',
          block.level === 1 ? 'text-base' : block.level === 2 ? 'text-sm' : 'text-xs',
        ]"
        v-html="renderInline(block.text || '')"
      />

      <ul v-else-if="block.type === 'list'" class="list-disc space-y-1.5 pl-5 min-w-0 max-w-full">
        <li
          v-for="(item, j) in block.items"
          :key="j"
          class="min-w-0 break-words [overflow-wrap:anywhere]"
          v-html="renderInline(item)"
        />
      </ul>

      <ol v-else-if="block.type === 'olist'" class="list-decimal space-y-1.5 pl-5 min-w-0 max-w-full">
        <li
          v-for="(item, j) in block.items"
          :key="j"
          class="min-w-0 break-words [overflow-wrap:anywhere]"
          v-html="renderInline(item)"
        />
      </ol>

      <blockquote
        v-else-if="block.type === 'quote'"
        class="border-l-2 border-primary/60 bg-muted/40 py-1.5 pl-3 pr-2 text-muted break-words [overflow-wrap:anywhere]"
        v-html="renderInline(block.text || '')"
      />

      <div
        v-else-if="block.type === 'code'"
        class="max-w-full overflow-hidden rounded-xl border border-default bg-elevated"
      >
        <div
          class="flex items-center justify-between border-b border-muted bg-muted/60 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted"
        >
          <span class="font-mono">{{ block.lang || "code" }}</span>
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            :icon="copiedIdx === idx ? 'i-lucide-check' : 'i-lucide-copy'"
            :label="copiedIdx === idx ? 'Copied' : 'Copy'"
            @click="copyCode(block.text || '', idx)"
          />
        </div>
        <div
          v-if="highlightedHtml[idx]"
          class="sse-shiki-block max-w-full overflow-x-auto"
          v-html="highlightedHtml[idx]"
        />
        <pre
          v-else
          class="max-w-full overflow-x-auto p-3 font-mono text-xs text-default"
        ><code>{{ block.text }}</code></pre>
      </div>

      <p
        v-else
        class="min-w-0 break-words [overflow-wrap:anywhere]"
        v-html="renderInline(block.text || '')"
      />
    </template>
  </div>
</template>
