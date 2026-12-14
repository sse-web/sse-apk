"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Loader2,
  ShieldCheck,
} from "lucide-react";

async function computeFileSha256(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function ChecksumVerifier({
  expectedSha256,
  fileName,
}: {
  expectedSha256: string;
  fileName: string;
}) {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{
    match: boolean;
    actual: string;
    pickedName: string;
  } | null>(null);

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setChecking(true);
    setResult(null);
    try {
      const actual = await computeFileSha256(file);
      const match =
        actual.toLowerCase() === expectedSha256.trim().toLowerCase();
      setResult({ match, actual, pickedName: file.name });
    } finally {
      setChecking(false);
      e.target.value = "";
    }
  }

  return (
    <div className="apk-inset space-y-2 rounded-xl p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="apk-text-secondary inline-flex items-center gap-1.5 font-bold">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          Verify Downloaded File Locally (SHA-256)
        </span>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1 text-[10px] font-extrabold text-emerald-400 transition hover:bg-emerald-500/20">
          {checking ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <FileCheck2 className="h-3 w-3" />
          )}
          <span>{checking ? "Hashing..." : `Select ${fileName}`}</span>
          <input type="file" onChange={onPickFile} className="hidden" />
        </label>
      </div>

      {result && (
        <div
          className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 ${
            result.match
              ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-400"
              : "border-rose-500/40 bg-rose-500/12 text-rose-400"
          }`}
        >
          {result.match ? (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="font-extrabold">
              {result.match
                ? `Verified Authentic (${result.pickedName})`
                : `Checksum Mismatch (${result.pickedName})`}
            </div>
            <div className="truncate font-mono text-[10px] opacity-85">
              Computed: {result.actual}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
