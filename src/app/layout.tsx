import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { TopNavbar } from "@/components/TopNavbar";

export const metadata: Metadata = {
  title: "SSE APK — Official Downloads for Android, Windows, macOS, Linux & iOS",
  description:
    "Download verified SSE APKs, Windows EXEs, macOS DMGs, Linux AppImages, iOS IPAs, and release packages with smart OS detection and SSE Accounts security.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#080c15" },
    { media: "(prefers-color-scheme: light)", color: "#edf1f7" },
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
            <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-8">
              {children}
            </main>
            <footer className="apk-divider apk-card-solid mt-auto border-x-0 border-b-0 border-t py-6 shadow-none">
              <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs sm:flex-row sm:px-6 lg:px-8">
                <div className="apk-text-muted font-medium">
                  © {new Date().getFullYear()} SSE World · SSE APK Official Distribution Portal
                </div>
                <div className="flex flex-wrap items-center gap-4 font-semibold">
                  <Link href="/" className="apk-text-secondary transition hover:opacity-80">
                    All Downloads
                  </Link>
                  <Link href="/downloads" className="apk-text-secondary transition hover:opacity-80">
                    My Downloads
                  </Link>
                  <Link href="/studio" className="apk-text-secondary transition hover:opacity-80">
                    Studio
                  </Link>
                </div>
              </div>
            </footer>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
