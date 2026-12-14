# Changelog

All notable changes to **SSE APK** are documented in this file.

## [1.0.0] - 2026-12-14

### Added
- Initialize Next.js 16 project with Tailwind CSS v4, TypeScript, and MongoDB storage (`16c2063`).
- Add authentication routes (`/api/auth/login`, `/api/auth/logout`, `/api/auth/callback/sse`) supporting OAuth (`16c2063`).
- Add comprehensive `README.md` for SSE APK distribution portal featuring dynamic OS auto-detection and multi-select filtering (`d23723c`).

---

## [1.0.0] - 2026-12-14

### Added
- Initial release of **SSE APK** (`sse-apk-web`) with Next.js 16, Tailwind CSS v4, MongoDB, and SSE Accounts OAuth 2.1 + PKCE.
- Dynamic client OS detection (Windows, macOS, Linux, Android, iOS) and interactive per-OS build switching.
- Multi-select OS filtering (`Any` / `All`), file format filtering (`.apk`, `.exe`, `.msi`, `.dmg`, `.AppImage`, `.deb`, `.ipa`, `.zip`), and search.
- Server-enforced login-gated downloads (`/api/downloads/[slug]/[releaseId]`) with personal download history (`/downloads`) and update detection.
- Admin Publisher Studio (`/studio`) with multi-platform toggles, release file manager, and 1-click GitHub Releases asset importer.
