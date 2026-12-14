"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, CheckSquare, Copy, Square, Terminal } from "lucide-react";
import { useThemeMode } from "@/components/ThemeProvider";
import { highlightCodeWithShiki, normalizeCodeLang } from "@/lib/shiki-highlight";

type MdBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; text: string }
  | { type: "code"; lang: string; code: string }
  | { type: "hr" }
  | { type: "blockquote"; lines: string[] }
  | {
      type: "list";
      ordered: boolean;
      items: Array<{ text: string; checked?: boolean }>;
    }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "paragraph"; text: string };

function parseMarkdownBlocks(raw: string): MdBlock[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const blocks: MdBlock[] = [];
  let i = 0;

  const isTableSeparator = (line: string) =>
    /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);

  const splitTableRow = (line: string) =>
    line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block (``` or ~~~)
    const fenceMatch = trimmed.match(/^(```|~~~)([^`~]*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const lang = (fenceMatch[2] || "").trim().split(/\s+/)[0] || "text";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith(marker)) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // consume closing fence
      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Heading (# .. ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(4, headingMatch[1].length) as 1 | 2 | 3 | 4;
      blocks.push({ type: "heading", level, text: headingMatch[2].trim() });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: qLines });
      continue;
    }

    // Markdown table
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        lines[i].includes("|")
      ) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Unordered or Checklist list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: Array<{ text: string; checked?: boolean }> = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        const itemBody = lines[i].trim().replace(/^[-*+]\s+/, "");
        const checkMatch = itemBody.match(/^\[( |x|X)\]\s+(.*)$/);
        if (checkMatch) {
          items.push({
            checked: checkMatch[1].toLowerCase() === "x",
            text: checkMatch[2],
          });
        } else {
          items.push({ text: itemBody });
        }
        i += 1;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: Array<{ text: string }> = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push({
          text: lines[i].trim().replace(/^\d+\.\s+/, ""),
        });
        i += 1;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    // Paragraph (join contiguous non-special lines)
    const pLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        cur.startsWith("```") ||
        cur.startsWith("~~~") ||
        /^#{1,4}\s+/.test(cur) ||
        cur.startsWith(">") ||
        /^[-*+]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(cur) ||
        (cur.includes("|") &&
          i + 1 < lines.length &&
          isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      pLines.push(cur);
      i += 1;
    }
    if (pLines.length > 0) {
      blocks.push({ type: "paragraph", text: pLines.join(" ") });
    }
  }

  return blocks;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRe =
    /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*|\[[^\]]+\]\((https?:\/\/[^\s)]+|\/[^\s)]*)\))/g;

  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={`c-${keyIdx++}`}
          className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[0.84em] font-semibold text-emerald-400"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (
      (token.startsWith("**") && token.endsWith("**")) ||
      (token.startsWith("__") && token.endsWith("__"))
    ) {
      nodes.push(
        <strong key={`b-${keyIdx++}`} className="apk-text-primary font-extrabold">
          {renderInlineMarkdown(token.slice(2, -2))}
        </strong>
      );
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      nodes.push(
        <del key={`s-${keyIdx++}`} className="apk-text-muted line-through">
          {renderInlineMarkdown(token.slice(2, -2))}
        </del>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {renderInlineMarkdown(token.slice(1, -1))}
        </em>
      );
    } else if (token.startsWith("[")) {
      const lm = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (lm) {
        const isExternal = /^https?:\/\//i.test(lm[2]);
        nodes.push(
          <a
            key={`a-${keyIdx++}`}
            href={lm[2]}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
            className="font-bold text-emerald-400 underline decoration-emerald-500/40 underline-offset-2 transition hover:text-emerald-300"
          >
            {lm[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }

  return nodes;
}

function ShikiCodeBlock({
  code,
  lang,
}: {
  code: string;
  lang: string;
}) {
  const { mode } = useThemeMode();
  const [html, setHtml] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const normalized = normalizeCodeLang(lang);

  useEffect(() => {
    let active = true;
    void highlightCodeWithShiki(code, normalized, mode).then((out) => {
      if (active) setHtml(out);
    });
    return () => {
      active = false;
    };
  }, [code, normalized, mode]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="apk-code-shell my-3 overflow-hidden rounded-2xl border border-slate-500/25">
      <div className="apk-divider flex items-center justify-between gap-2 border-b bg-slate-900/45 px-3.5 py-2 text-[10px]">
        <span className="apk-text-muted inline-flex items-center gap-1.5 font-mono font-bold uppercase tracking-wider">
          <Terminal className="h-3 w-3 text-emerald-400" />
          {normalized === "text" ? "code" : normalized}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="apk-text-secondary inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 font-bold transition hover:bg-emerald-500/15 hover:text-emerald-400"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {html ? (
        <div
          className="apk-shiki-container overflow-x-auto text-xs leading-relaxed"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <pre className="apk-inset apk-text-secondary overflow-x-auto p-3.5 font-mono text-xs leading-relaxed">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
}

export function MarkdownViewer({
  content,
  className = "",
  emptyText = "No notes provided.",
}: {
  content: string;
  className?: string;
  emptyText?: string;
}) {
  const blocks = useMemo(
    () => (content?.trim() ? parseMarkdownBlocks(content) : []),
    [content]
  );

  if (blocks.length === 0) {
    return <p className="apk-text-muted text-xs italic">{emptyText}</p>;
  }

  return (
    <div className={`apk-markdown space-y-2.5 text-xs leading-relaxed sm:text-[13px] ${className}`}>
      {blocks.map((block, idx) => {
        if (block.type === "heading") {
          if (block.level === 1) {
            return (
              <h1
                key={idx}
                className="apk-text-primary mt-3 border-b border-slate-500/20 pb-1.5 text-base font-black sm:text-lg"
              >
                {renderInlineMarkdown(block.text)}
              </h1>
            );
          }
          if (block.level === 2) {
            return (
              <h2
                key={idx}
                className="apk-text-primary mt-3 text-sm font-black sm:text-base"
              >
                {renderInlineMarkdown(block.text)}
              </h2>
            );
          }
          if (block.level === 3) {
            return (
              <h3
                key={idx}
                className="apk-text-primary mt-2.5 flex items-center gap-1.5 text-[13px] font-extrabold text-emerald-400 sm:text-sm"
              >
                {renderInlineMarkdown(block.text)}
              </h3>
            );
          }
          return (
            <h4 key={idx} className="apk-text-primary mt-2 text-xs font-extrabold uppercase tracking-wide">
              {renderInlineMarkdown(block.text)}
            </h4>
          );
        }

        if (block.type === "hr") {
          return <hr key={idx} className="apk-divider my-3 border-t" />;
        }

        if (block.type === "blockquote") {
          return (
            <blockquote
              key={idx}
              className="apk-inset apk-text-secondary my-2.5 space-y-1 rounded-xl border-l-4 border-emerald-500 px-3.5 py-2.5 text-xs"
            >
              {block.lines.map((ql, qIdx) => (
                <p key={qIdx}>{renderInlineMarkdown(ql)}</p>
              ))}
            </blockquote>
          );
        }

        if (block.type === "code") {
          return <ShikiCodeBlock key={idx} code={block.code} lang={block.lang} />;
        }

        if (block.type === "table") {
          return (
            <div
              key={idx}
              className="apk-inset my-2.5 overflow-x-auto rounded-2xl"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="apk-divider border-b bg-slate-500/10">
                    {block.headers.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        className="apk-text-primary px-3 py-2 font-extrabold"
                      >
                        {renderInlineMarkdown(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="apk-divider divide-y">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="apk-text-secondary px-3 py-2">
                          {renderInlineMarkdown(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === "list") {
          if (block.ordered) {
            return (
              <ol key={idx} className="apk-text-secondary list-decimal space-y-1.5 pl-5">
                {block.items.map((item, lIdx) => (
                  <li key={lIdx} className="leading-relaxed">
                    {renderInlineMarkdown(item.text)}
                  </li>
                ))}
              </ol>
            );
          }
          return (
            <ul key={idx} className="apk-text-secondary space-y-1.5 pl-1">
              {block.items.map((item, lIdx) => (
                <li key={lIdx} className="flex items-start gap-2 leading-relaxed">
                  {typeof item.checked === "boolean" ? (
                    item.checked ? (
                      <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <Square className="apk-text-muted mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )
                  ) : (
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  )}
                  <span className="min-w-0 flex-1">
                    {renderInlineMarkdown(item.text)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={idx} className="apk-text-secondary leading-relaxed">
            {renderInlineMarkdown(block.text)}
          </p>
        );
      })}
    </div>
  );
}
