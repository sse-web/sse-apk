# SSE APK v2.0

Official multi-platform APK, EXE, DMG, Linux, and IPA distribution portal for **SSE World** with **Live GitHub Releases Auto-Fetch**, **Multi-App / Edition Filtering** (e.g. FocusFlow & FocusFlow Lite), **Deduplicated Collapsible Shiki Release Notes**, **QR Code Mobile Transfer**, and **Login-Gated `/api/download` Streaming**.

## Highlights
- **Live GitHub Releases Auto-Fetch (`src/lib/github-sync.ts`):** Zero MongoDB bloat — link any `owner/repo` with ETag (`If-None-Match`) caching, format filters (`.apk` ON / `.aab` OFF by default), and Include/Exclude filename keyword rules so one GitHub release can cleanly power both **FocusFlow** and **FocusFlow Lite** (as separate apps OR as Edition pills inside one app).
- **Version-Grouped UI & Collapsible Shiki Release Notes:** Files are grouped by version (`v2.4.0`) with a single collapsible Markdown + Shiki release notes accordion per version — never duplicated across every `.apk`/`.aab` file.
- **Edition & Format Filtering:** Auto-detects `Standard`, `Lite`, `Pro`, `Beta`, `Debug`, etc. from filenames and prioritizes directly installable `.apk` builds over `.aab` Play Store bundles.
- **Instant GitHub Release Webhook (`/api/webhooks/github`):** Optional HMAC-SHA256 verified webhook plus 1-click **Sync GitHub** buttons in Studio and App pages.
- **Offline QR Code Transfer Modal (`QrDownloadModal.tsx`):** Scan from your Android/iOS phone when browsing on Desktop.
- **Login-Gated `/api/download` Streaming Proxy:** Streams files directly from SSE APK with Range resume support, download counters for both auto-fetched and manual builds, and personal download history (`/downloads`).

## Setup
```bash
npm install
cp .env.example .env.local
npm run typecheck
npm run build
```

## In-app delta updates
Apps can update themselves through this site with small patches instead of full downloads. See [`docs/IN-APP-UPDATES.md`](docs/IN-APP-UPDATES.md).
- `GET /api/updates/<slug>?edition=…&version=…&code=…` answers with the newest version, the full APK and patches.
- `GET /api/updates/<slug>/file?…` redirects to the file on GitHub.
