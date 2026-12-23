# Changelog

All notable changes to **SSE APK** are documented in this file.

## [4.3.0] - 2026-12-23

### Added
- Continuously moving **Featured apps** row for every app marked featured or recommended (no limit).
- **Saved apps** (heart on each card, kept in the browser), **sorting** and a **New** badge for releases from the last 14 days.

### Changed
- App editor split into 8 steps. When editing, any step opens directly and **Save changes** works from every step.

### Fixed
- White lines from borders with no colour set.
- Page content showing through the header and bottom bar.
- Wrapped download button and stray separator on the app page.

## [4.2.0] - 2026-12-23

### Changed
- **Premium store redesign (laptop + mobile):** new ink-and-azure palette with a brass "verified" accent, replacing the emerald theme. Colours are remapped at the root (`src/app/globals.css`, including the Tailwind `emerald`/`teal` scale), so every page - app details, Downloads, Studio, sign-in - picks up the new look.
- **Home page (`src/app/page.tsx`):** a featured app now opens the store, followed by a searchable grid with platform and category chips. `Ctrl K` or `/` focuses search.
- **App cards (`src/components/AppCard.tsx`):** larger icons, version, compact download counts and platform icons.
- **Mobile navigation (`src/components/BottomNav.tsx`):** pill highlight on the active tab and a taller touch target.

### Added
- **Smart download hero (`src/components/FeaturedHero.tsx`):** detects the visitor's device and leads with one button such as "Download for Windows" with version, file type and size. Other platforms sit one tap away.
- **Checksum + trust row:** shows the build's SHA-256 with a copy button when available, or "Official release" for builds fetched live from GitHub.
- **Send it to your phone:** on laptop, a QR panel opens the Android (or iOS) download on a phone, using the existing sign-in and auto-download flow.
- `src/lib/detect-os.ts` (device detection and number/hash formatting) and an `xl` icon size in `AppIconBadge`.
- Keyboard focus rings and reduced-motion support.

## [2.1.0] - 2026-12-18

### Added
- **In-app delta updates (`/api/updates/[slug]`, `/api/updates/[slug]/file`, `src/lib/update-core.ts`, `src/lib/updates.ts`):**
  - Installed apps can ask the site for the newest version and receive the smallest download: a patch from the version they have, or the full file. The site reads a per-edition update manifest (`<App>-update-<edition>.json`) from the newest GitHub release, so it works for any app whose release workflow publishes one.
  - File downloads are redirects to GitHub, so large files are not streamed through the website. Only plain `.apk` and `.patch` files found in the release's own asset list can be reached.
  - Update checks and patch/full downloads are counted on each app (`updateStats`).
  - The GitHub release webhook also clears the update cache. See `docs/IN-APP-UPDATES.md`.
- **"Full" edition label (`src/lib/platforms.ts`):** files named `...-full.apk` are shown as the **Full** edition, and are preferred like Standard when no edition is chosen.

## [2.0.0] - 2026-12-15

### Added
- **Live GitHub Releases Auto-Fetch (`src/lib/github-sync.ts`, `src/lib/apps-store.ts`):**
  - Apps can now auto-fetch releases directly from GitHub (`owner/repo`) using ETag (`If-None-Match`) conditional caching without storing giant duplicated release payloads in MongoDB.
  - Supports **Include / Exclude Filename Keyword Filters** (e.g. `Exclude: lite` for FocusFlow and `Include: lite` for FocusFlow Lite from the same repo) and **Allowed Format Filters** (with `.aab` Play Store bundles excluded by default while `.apk`, `.exe`, `.dmg`, `.AppImage`, `.ipa` are enabled).
- **Multi-Edition Auto-Detection & APK-First Selection (`src/lib/platforms.ts`, `src/components/AppCard.tsx`, `src/app/app/[slug]/page.tsx`):**
  - Automatically tags filenames with editions (`Standard`, `Lite`, `Pro`, `Mini`, `Beta`, `Portable`, etc.), shows **Edition** and **Format** filter pills, and prioritizes `.apk` over `.aab` for the primary Android Download CTA.
- **Version-Grouped App Page & Deduplicated Collapsible Shiki Release Notes (`src/app/app/[slug]/page.tsx`):**
  - Normalized release notes into a per-version `releaseNotes` map instead of repeating full Markdown changelogs on every asset, rendered inside a clean collapsible **Release Notes** toggle per version.
- **Offline QR Code Mobile Transfer (`src/components/QrDownloadModal.tsx`):**
  - Added a **QR Code** button on `/app/[slug]` generating a scannable offline SVG QR code to jump from Desktop straight to Android/iOS downloads.
- **GitHub Release Webhook & Admin Force Sync (`/api/webhooks/github`, `/api/admin/sync`, `/studio`):**
  - Added HMAC-SHA256 verified webhook cache invalidation plus 1-click **Sync GitHub** / **Sync All GitHub** buttons in Studio and App pages.
- **Upgraded 4-Step Locked Wizard (`src/components/AppWizardForm.tsx`):**
  - Step 3 now supports Live GitHub Auto-Fetch with **Test & Preview Live Match**, showing matched builds, detected editions, and skipped files (`.aab`, metadata, excluded keywords) before publishing.

## [1.1.0] - 2026-12-14
- Added `/api/download` streaming proxy, Shiki Markdown reader, `/app/add` & `/app/[slug]/edit` 4-step locked wizard, and SHA-256 local verifier.

## [1.0.0] - 2026-12-14
- Initial SSE APK release.
