# SSE APK (Nuxt 4 + Nuxt UI v4) — v3.0.0

Official app distribution hub for the SSE ecosystem, rebuilt with **Nuxt 4**, **Nuxt UI v4 (`@nuxt/ui`)**, **Tailwind CSS v4**, and **Nitro** serverless APIs.

## Features

- **Nuxt UI v4 Dark & Light Design**: Semantic color system (`emerald` primary, `slate` neutral), instant theme switcher (`<UColorModeButton />`), and crisp high-contrast surfaces.
- **Strict Single Latest Release**: Automatically highlights only the newest stable, non-prerelease, non-deprecated build in an expanded hero card.
- **All GitHub Releases & Pre-releases**: Paginates through all GitHub releases (up to 500 per app), with channel filters (`All`, `Stable`, `Pre-releases`, `Deprecated`).
- **Accordion History for Older Versions**: Collapsible `<UAccordion type="multiple" />` with Expand All / Collapse All controls.
- **Wildcard Deprecation Blocking**: Block exact versions or version ranges (`v1.x`, `v1.1.x`, `1.*`) using a combobox + checkbox selector in both the Studio wizard and the App Detail Admin panel. Blocked versions return HTTP `403` at `/api/download`.
- **PNG Logo Upload**: Upload PNG/WebP/JPG icons (auto-resized to 256×256 transparent PNG data URI), paste an image URL, or embed inline SVG.
- **Differential Updates & SHA-256 Verification**: Preserves `/api/updates/[slug]` manifests, streaming Range-enabled `/api/download`, QR codes, and client-side Web Crypto SHA-256 verification.

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

## Production Build & Vercel Deployment

```bash
npm run build
```

All existing Vercel environment variables (`MONGODB_URI`, `SSE_CLIENT_ID`, `SSE_CLIENT_SECRET`, `SESSION_SECRET`, `GITHUB_API_TOKEN`, `APK_ADMIN_*`, etc.) work out of the box. In Vercel Project Settings, ensure the **Framework Preset** is set to **Nuxt.js**.
