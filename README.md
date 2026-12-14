# SSE APK v1.0

Official multi-platform app & file distribution portal for **SSE World** supporting Android (`.apk`, `.aab`), Windows (`.exe`, `.msi`), macOS (`.dmg`, `.pkg`), Linux (`.AppImage`, `.deb`, `.rpm`), iOS (`.ipa`), and archives (`.zip`, `.tar.gz`).

## Key Features
- **Dynamic OS Auto-Detection:** Automatically detects the visitor's OS (Windows, macOS, Linux, Android, iOS) and prioritizes the matching download button; clicking any OS badge/tab dynamically switches to that OS's build.
- **Multi-Select OS & File Format Filtering:** Visitors can select multiple operating systems simultaneously (`Match Any OS` or `Match All OS`), filter by file extension (`.apk`, `.exe`, `.ipa`, `.dmg`, `.AppImage`, etc.), filter by category, or search.
- **Strict Login-Gated Downloads:** Raw download URLs are stripped from public APIs and protected behind `GET /api/downloads/[slug]/[releaseId]` requiring a valid SSE Accounts OAuth 2.1 + PKCE session.
- **My Downloads (`/downloads`):** Personal download history with automatic "Update Available" badges when newer versions are released.
- **Publisher Studio (`/studio`):** Admin dashboard to create/edit apps, toggle multi-OS availability, manage releases/checksums, and 1-click import assets from any GitHub Release.

## Setup
```bash
npm install
cp .env.example .env.local
npm run typecheck
npm run build
```
