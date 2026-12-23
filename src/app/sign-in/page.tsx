import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  Lock,
  LogIn,
  ShieldCheck,
} from "lucide-react";
import { sanitizeNextPath } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const nextPath = sanitizeNextPath(sp.next, "/");
  const error = sp.error ? sp.error.trim() : null;

  return (
    <div className="mx-auto mt-10 max-w-md space-y-5">
      <Link
        href="/"
        className="apk-link inline-flex items-center gap-1.5 text-xs font-bold"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to SSE APK
      </Link>

      <div className="apk-hero space-y-5 rounded-3xl p-7 text-center sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-500 text-white shadow-lg shadow-emerald-600/25">
          <Download className="h-7 w-7" />
        </div>

        <div className="space-y-1.5">
          <h1 className="apk-text-primary text-2xl font-black tracking-tight">
            Sign in to Download
          </h1>
          <p className="apk-text-secondary text-xs leading-relaxed">
            An <strong>SSE Account</strong> is required before downloading APK,
            EXE, DMG, Linux, or IPA files from <strong>SSE APK</strong>.
          </p>
        </div>

        {error && (
          <div className="apk-badge-deprecated flex items-start gap-2 rounded-2xl p-3.5 text-left text-xs font-semibold">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <a
          href={`/api/auth/login?next=${encodeURIComponent(nextPath)}`}
          className="apk-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold"
        >
          <LogIn className="h-4 w-4" />
          Continue with SSE Accounts
        </a>

        <div className="apk-inset apk-text-secondary flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-[11px] font-medium">
          <Lock className="apk-accent-amber h-3.5 w-3.5 shrink-0" />
          <span>After sign-in, your download resumes automatically.</span>
        </div>

        <div className="apk-text-muted inline-flex items-center justify-center gap-1.5 text-[11px]">
          <ShieldCheck className="apk-accent-emerald h-3.5 w-3.5" />
          Protected by SSE Accounts OAuth 2.1 + PKCE
        </div>
      </div>
    </div>
  );
}
