# SSE Store (Nuxt 4 + Nuxt UI v4) — v3.0.0

Official app distribution hub for the SSE ecosystem, built with **Nuxt 4**, **Nuxt UI v4 (`@nuxt/ui`)**, **Tailwind CSS v4**, and **Nitro** serverless APIs.

## 3 Switchable UI Themes (Zero Code Changes Needed)

Switch between all three complete UI experiences anytime — via URL, the built-in **UI Style switcher** in the header/sidebar, or the `NUXT_PUBLIC_DEFAULT_UI_THEME` environment variable:

| Theme | Route | Description |
| --- | --- | --- |
| **Native Bento** | `/bento` | Airy App Store storefront, 4-column horizontal stats strip, inline Download + QR/Share row, clean mobile bottom tabs |
| **Linear Precision** | `/linear` | Razor-thin 1px hairline developer hub, subtle emerald spotlight, 2-column sticky sidebar + release timeline, monochrome primary CTAs |
| **Expressive Aurora** | `/expressive` | Ambient icon-tinted hero banners, desktop left sidebar, soft rounded cards, and floating glassmorphic mobile bottom dock |

Visiting `/bento`, `/linear`, or `/expressive` saves the selection in a persistent SSR-safe cookie (`sse_ui_theme`) so every page (`/app/[slug]`, `/downloads`, `/studio`) stays in that UI style.

To change the site-wide default on Vercel without editing any file, set:
```bash
NUXT_PUBLIC_DEFAULT_UI_THEME=bento   # or linear, or expressive
```

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

## Production Build

```bash
npm run build
```
