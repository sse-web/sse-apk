# In-app updates (delta updates for installed apps)

Installed apps can ask this website for updates. The website tells them the newest version and the **smallest way to get it**: a
patch from the version they have, or the full file. The app downloads only that, rebuilds the new APK on the phone, and installs it
over the old one, which keeps the user's data. This works for any app on the site whose releases carry an update manifest.

## Add an app to the update system
1. Add the app in **Studio** with its GitHub repository (`owner/repo`) as usual (Live GitHub Auto-Fetch). The repository's releases must be public.
2. In the app's release workflow, publish with each release, per edition:
   - the full APK, for example `FocusFlow-v3.2.0-full.apk`
   - one patch from each of the last few versions, for example `FocusFlow-v3.2.0-full-from-3.1.0.patch`
   - a manifest, for example `FocusFlow-update-full.json`
   FocusFlow's workflow does this with `scripts/make-update.py` (see that repository's `docs/UPDATES.md`). The manifest name must end in
   `update-<edition>.json`, where the edition is the word in the APK name (`full`, `lite`, ...).
3. Nothing else. The website finds the manifest on the newest release, and the `.patch` and `.json` files do not appear in the public download list.
4. In the app, point it at this website and the app's slug (FocusFlow: `UPDATE_URL` and `UPDATE_SLUG` repository variables).

## The API (public, no sign-in)
### `GET /api/updates/<slug>?edition=full&version=3.1.0&code=56`
```json
{
  "ok": true, "supported": true, "updateAvailable": true, "tag": "v3.2.0",
  "latest": {
    "version": "3.2.0", "versionCode": 57, "notes": "What is new…",
    "apk": { "url": ".../api/updates/focusflow/file?edition=full&tag=v3.2.0&name=FocusFlow-v3.2.0-full.apk", "size": 37748736, "sha256": "…" },
    "patches": [
      { "fromVersion": "3.1.0", "fromVersionCode": 56, "fromSha256": "…", "url": ".../file?...-from-3.1.0.patch",
        "size": 2150400, "sha256": "…", "algo": "bsdiff-bz2" }
    ]
  }
}
```
- `edition` picks which manifest to read. `code` (the installed versionCode) decides whether an update exists; `version` is the fallback.
- The app chooses the patch whose `fromSha256` equals the SHA-256 of the APK it has installed. No match means the full APK.
- `supported: false` means the app has no GitHub repository. `updateAvailable: false` with `latest: null` means no release has a manifest yet.
- Answers are cached at the edge for 2 minutes. A release webhook (`/api/webhooks/github`) clears the cache at once. Add `&refresh=1` to force a fresh read.

### `GET /api/updates/<slug>/file?edition=full&tag=v3.2.0&name=<file>`
Answers with a **302 redirect to the file on GitHub**, so big files are not streamed through the website (no function time limit, no extra
bandwidth). Only `.apk` and `.patch` files that really are on a recent release can be reached. Supports resuming because the browser or app talks to GitHub.

## Safety
- Android only installs an update that is signed with the **same key** as the installed app, so even a tampered file cannot replace the app.
- The app also checks the SHA-256 of the patch and of the rebuilt APK before installing, and falls back to the full APK if anything differs.
- The file route cannot be used as an open redirect: the file name must be a plain `.apk` or `.patch` name found in the release's own asset list.

## Counters
Each app record gets `updateStats` in MongoDB: `checks`, `patchDownloads`, `fullDownloads`, `lastAt`. The ratio of patch to full downloads shows how much is saved.

## Try it
```bash
curl "https://<your-site>/api/updates/focusflow?edition=full&version=3.1.0&code=56"
curl -I "https://<your-site>/api/updates/focusflow/file?edition=full&tag=v3.2.0&name=FocusFlow-v3.2.0-full.apk"   # expect 302
```

## Big apps
Patches are made with `bsdiff`, which needs roughly ten times the file's size in memory on the build machine. That suits APKs up to a few hundred megabytes.
For a 1 GB app, build the patch on a larger machine, or add another patch type (the manifest has an `algo` field, and apps ignore types they do not know).

## Companion plugins
A release opts in by attaching `<App>-plugins.json` with files named `<App>-Plugin-<name>-v<version>.apk`.
- Those files are left out of the app's download list and shown under **Plugins** on the app page.
- `GET /api/plugins/<slug>` lists them; `?file=<name>` redirects to a listed file. Like the update API, it is public.
- Releases without a plugin list behave exactly as before.

Test with `node tests/plugins.test.js`.
