import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { TopNavbar } from "@/components/TopNavbar";
import { BottomNav } from "@/components/BottomNav";

export const metadata: Metadata = {
  title: "SSE Store — Official App Store for Android, Windows, macOS & Linux",
  description:
    "Download verified SSE APKs, Windows EXEs, macOS DMGs, and Linux packages with smart OS detection and SSE Accounts security.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0a0e17" },
    { media: "(prefers-color-scheme: light)", color: "#eef1f8" },
  ],
};

const themeScript = `(function(){try{var m=localStorage.getItem("sse_apk_theme")==="light"?"light":"dark";var r=document.documentElement;r.classList.remove("light","dark");r.classList.add(m);}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-screen flex-col antialiased">
        <ThemeProvider>
          <AuthProvider>
            <TopNavbar />
            <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 sm:pt-6 md:pb-16">
              {children}
            </main>
            <footer className="apk-divider apk-card-solid mt-auto hidden border-x-0 border-b-0 border-t py-6 shadow-none md:block">
              <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs sm:flex-row sm:px-6">
                <div className="apk-text-muted font-medium">
                  © {new Date().getFullYear()} SSE World · SSE Store Official Distribution Portal
                </div>
                <div className="flex flex-wrap items-center gap-4 font-semibold">
                  <Link href="/" className="apk-text-secondary transition hover:opacity-80">
                    Store
                  </Link>
                  <Link href="/downloads" className="apk-text-secondary transition hover:opacity-80">
                    Downloads
                  </Link>
                  <Link href="/studio" className="apk-text-secondary transition hover:opacity-80">
                    Studio
                  </Link>
                </div>
              </div>
            </footer>
            <BottomNav />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
