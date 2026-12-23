"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { Check, Copy, QrCode, Smartphone, X } from "lucide-react";

export function QrDownloadModal({
  open,
  title,
  subtitle,
  url,
  onClose,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  url: string;
  onClose: () => void;
}) {
  const [svgMarkup, setSvgMarkup] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !url) return;
    let active = true;
    void QRCode.toString(url, {
      type: "svg",
      margin: 2,
      width: 220,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup("");
      });
    return () => {
      active = false;
    };
  }, [open, url]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[1400] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="apk-menu apk-pop-in w-full max-w-sm space-y-4 rounded-3xl p-6 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 text-left">
          <div className="min-w-0">
            <div className="apk-accent-emerald inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider">
              <QrCode className="h-3.5 w-3.5" />
              Scan on Phone
            </div>
            <h3 className="apk-text-primary mt-0.5 truncate text-base font-black">
              {title}
            </h3>
            {subtitle && (
              <p className="apk-text-muted truncate font-mono text-[11px]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR dialog"
            className="apk-icon-btn inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-auto inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-3 shadow-lg">
          {svgMarkup ? (
            <div
              className="h-[220px] w-[220px] [&>svg]:h-full [&>svg]:w-full"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
          ) : (
            <div className="flex h-[220px] w-[220px] items-center justify-center text-xs text-slate-500">
              Generating QR...
            </div>
          )}
        </div>

        <div className="apk-inset apk-text-secondary flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11px]">
          <Smartphone className="apk-accent-emerald h-3.5 w-3.5 shrink-0" />
          <span>Point your Android or iOS camera to open this download</span>
        </div>

        <button
          type="button"
          onClick={() => void copyUrl()}
          className="apk-btn-secondary inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
        >
          {copied ? (
            <>
              <Check className="apk-accent-emerald h-3.5 w-3.5" />
              <span className="apk-accent-emerald">Link Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Direct Link</span>
            </>
          )}
        </button>
      </div>
    </div>,
    document.body
  );
}
