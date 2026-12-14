# SkillForge — Final Delivery Report

Updated: 2026-12-14 14:40
Commit deployed: `ac47259` (`feat: forge-at-night redesign, QA agents, native shell and brand artwork`)

## Live site

**https://yoredream03-ux.github.io/SKILLFORGE-PRO/**

Verified live after deployment (`2026-12-14T14:35Z`, GitHub deployment SHA `ac47259`):

- Root returns **200** and serves the new app shell (`<div id="root">`, theme-color `#090910`).
- CSS bundle `index-DrsPTz8N.css` contains the redesign tokens/primitives:
  `glass-card`, `page-shell`, `page-header`, `brand-mark`, `btn-ember`, `nav-indicator`,
  `oklch(14.5% .014 285)`, `oklch(79% .14 65)` — and **no** `0b1020`.
- JS bundle `index-pqT4bMJG.js` contains all eight feature routes and the `/SKILLFORGE-PRO/` base.
- `favicon.svg` now uses the ember palette (`#f8a64f` → `#941903`); old indigo/cyan gone.
- Subroutes resolve: `/SKILLFORGE-PRO/marketplace/` → 200 and renders the app shell.
  Extensionless paths (`/marketplace`) return **301** to the trailing-slash form (GitHub Pages directory behaviour).
- Old bundle hash `B83LUFMP` is referenced nowhere on the live site.

## APK

| Field | Value |
| --- | --- |
| Path | `android/app/build/outputs/apk/debug/app-debug.apk` |
| **Download** | **https://github.com/yoredream03-ux/SKILLFORGE-PRO/releases/download/v5.0.0-android-debug/app-debug.apk** |
| Release page | https://github.com/yoredream03-ux/SKILLFORGE-PRO/releases/tag/v5.0.0-android-debug |
| Size | 4.70 MB (4,930,555 bytes) |
| SHA-256 | `9ee0a12b6a24614a85ab5c9c9980fd014477963bf0299e3d8eeecf22325b8df7` |
| Package | `com.skillforge.os` 1.0 (1) · minSdk 24 / targetSdk 36 · v2-signed · universal |
| Build | `BUILD SUCCESSFUL` from commit `ac47259` |

### APK contains the redesigned app

- Packaged web assets **14/14 byte-identical** to the web build.
- New launcher icons, adaptive foreground and all 11 splash PNGs are **byte-identical** inside the APK (verified by SHA-256 per entry, not just by name).
- Adaptive icon background is `#090910`; splash top-left pixel is obsidian, not the old navy.
- Production build proof: single JS entry + imported React chunk, minified, no dev env refs, no Vite client, no source maps, no React development build.

## Test results (all executed on the final tree)

| Suite | Result |
| --- | --- |
| `npm run verify` | **236/236 tests**, 32 files, ESLint clean, tsc clean, 0 contrast failures, build OK |
| `npm run qa:apk` | **43/43 checks**, 0 high, 0 medium |
| `npm run build:pages` | **34/34** checks at base `/SKILLFORGE-PRO/` |
| `npm run qa:agent --base=/SKILLFORGE-PRO/` | **15/15 routes**, 7/7 assets, 48 render passes, 0 findings |
| GitHub Actions | CI **success**, Deploy to GitHub Pages **success** |

## Fixed in this round

1. Launcher artwork: obsidian/ember adaptive icon background (`#090910`), regenerated `ic_launcher`, `ic_launcher_round`, `ic_launcher_foreground`.
2. Splash screens: all 11 density/orientation PNGs regenerated (obsidian field, centred ember mark).
3. Web/PWA icons + `favicon.svg` regenerated from the same ember mark.
4. New `scripts/brand-icons.mjs` (`npm run icons:brand`) derives every colour from the CSS OKLCH tokens, so artwork cannot drift again.
5. APK agent gained sync-freshness, production-proof, palette-parity and install-classification checks.

## Remaining issues

1. **Device installation not performed** — Termux is an `untrusted_app` (uid 10202); `pm install`/`cmd`/`am` are all permission-denied and no `adb` exists. Classification: **device restriction, not APK configuration**. The APK passes every installability check.
2. **No release keystore** — the published APK is debug-signed and `debuggable=true`. Store distribution needs `assembleRelease` plus signing config.
3. **`public/og-cover.*` still uses the old palette** (social preview art, not app UI).
4. **Unused template vector** `res/drawable/ic_launcher_background.xml` still carries the teal `#26A69A` placeholder; nothing references it.
5. GitHub Pages ignores `_headers` / `_redirects`; `404.html` is the SPA fallback.
6. CI annotates Node 20 deprecation for pinned actions (checkout/configure-pages/setup-node/upload-artifact) — cosmetic today.

## Exact next steps

1. Install the APK on a phone via the direct link, smoke-test all 8 routes at 360/768/1280 px and RTL.
2. Generate a release keystore when Play Store distribution is planned.
3. Refresh `og-cover.*` when social artwork is designed.
4. Optionally remove the unused teal template vector.
