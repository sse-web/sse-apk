import type { Highlighter } from "shiki";

const SUPPORTED_LANGS = [
  "bash",
  "shell",
  "sh",
  "typescript",
  "ts",
  "tsx",
  "javascript",
  "js",
  "jsx",
  "json",
  "yaml",
  "yml",
  "python",
  "py",
  "kotlin",
  "swift",
  "java",
  "go",
  "rust",
  "html",
  "css",
  "xml",
  "sql",
  "diff",
  "markdown",
  "md",
  "powershell",
  "dockerfile",
] as const;

const LANG_ALIAS_MAP: Record<string, string> = {
  sh: "bash",
  zsh: "bash",
  shell: "bash",
  console: "bash",
  ts: "typescript",
  js: "javascript",
  py: "python",
  yml: "yaml",
  md: "markdown",
  ps1: "powershell",
  pwsh: "powershell",
};

let highlighterPromise: Promise<Highlighter> | null = null;

async function getShikiHighlighter(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = import("shiki").then(({ createHighlighter }) =>
      createHighlighter({
        themes: ["night-owl", "one-light"],
        langs: [
          "bash",
          "typescript",
          "tsx",
          "javascript",
          "jsx",
          "json",
          "yaml",
          "python",
          "kotlin",
          "swift",
          "java",
          "go",
          "rust",
          "html",
          "css",
          "xml",
          "sql",
          "diff",
          "markdown",
          "powershell",
          "dockerfile",
        ],
      })
    );
  }
  return highlighterPromise;
}

export function normalizeCodeLang(raw?: string | null): string {
  const cleaned = (raw || "").trim().toLowerCase().replace(/^language-/, "");
  if (!cleaned) return "text";
  const mapped = LANG_ALIAS_MAP[cleaned] || cleaned;
  return (SUPPORTED_LANGS as readonly string[]).includes(mapped) ? mapped : "text";
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function highlightCodeWithShiki(
  code: string,
  lang: string,
  mode: "dark" | "light"
): Promise<string> {
  const normalizedLang = normalizeCodeLang(lang);
  const theme = mode === "light" ? "one-light" : "night-owl";

  if (normalizedLang === "text") {
    return `<pre class="shiki"><code>${escapeHtml(code)}</code></pre>`;
  }

  try {
    const hl = await getShikiHighlighter();
    return hl.codeToHtml(code, {
      lang: normalizedLang,
      theme,
    });
  } catch {
    return `<pre class="shiki"><code>${escapeHtml(code)}</code></pre>`;
  }
}
