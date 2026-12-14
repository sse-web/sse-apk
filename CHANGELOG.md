# Changelog

All notable changes to **SSE APK** are documented in this file.

## [1.1.0] - 2026-12-14

### Added
- **Direct `/api/download` Streaming Proxy (`src/app/api/download/route.ts`):**
  - Replaced external GitHub redirect downloads with a login-gated streaming download proxy (`/api/download?app=<slug>&release=<id>`). Downloads now stay on SSE APK with proper `Content-Disposition`, MIME types, Range support, and background telemetry logging.
- **Proper Markdown Reader with Shiki (`src/components/MarkdownViewer.tsx`, `src/lib/shiki-highlight.ts`):**
  - Added full Markdown rendering (headings, bold/italic, inline code, links, lists, checklists, blockquotes, tables) with **Shiki** syntax highlighting (`night-owl` for dark mode, `one-light` for light mode) and 1-click Copy buttons on fenced code blocks across release changelogs, app descriptions, and wizard previews.
- **Dedicated `/app/add` & `/app/[slug]/edit` 4-Step Locked Wizard (`src/components/AppWizardForm.tsx`):**
  - Built a strictly gated 4-step workflow (**1. App Identity → 2. OS Platforms → 3. Files & GitHub Importer → 4. Review & Publish**) where future steps stay locked until prior steps pass validation.
- **Smart Filtered GitHub Asset Importer (`src/app/api/admin/github-release/route.ts`):**
  - Automatically filters GitHub Releases to installable app/archive files (`.apk`, `.aab`, `.exe`, `.msi`, `.dmg`, `.pkg`, `.AppImage`, `.deb`, `.rpm`, `.ipa`, `.zip`, `.tar.gz`), skipping `.blockmap`, `.yml`, `.sha256`, and metadata files, with selective checkboxes, release version picker, and automatic SHA-256 digest extraction.
- **In-Browser SHA-256 File Verifier & Screenshots Lightbox (`src/components/ChecksumVerifier.tsx`, `src/app/app/[slug]/page.tsx`):**
  - Added Web Crypto SHA-256 local file verification, an **All Files** tab, shareable OS deep links, app screenshots gallery with lightbox, and quick Admin Edit shortcuts.

## [1.0.0] - 2026-12-14
- Initial release of SSE APK with dynamic OS detection, multi-select OS filters, login-gated downloads, and Publisher Studio.
