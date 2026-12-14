# SkillForge — Final APK & Deployment Report

Generated: 2026-12-14 12:50
Branch: `main` @ `fee572a` — nothing committed, pushed, or deployed.

## Final APK

| Field | Value |
| --- | --- |
| Path | `android/app/build/outputs/apk/debug/app-debug.apk` |
| Size | **4.70 MB** (4,930,555 bytes) |
| SHA-256 | `53ba9c0ef150af44beb9866b27678b87e3acd58698e46abc2586a8a4b77e92bb` |
| Package | `com.skillforge.os` 1.0 (1) |
| SDK | min 24 / target 36 |
| Signature | Android debug key, APK Signature Scheme **v2** (valid for minSdk 24+) |
| Native libs | none — universal APK, no ABI split |
| Built | 2026-12-14 12:36 |

## Latest redesign inside the APK — verified

- Packaged web assets: **14/14 byte-identical** to `dist/` (index HTML, entry JS, React chunk, CSS, icons, manifest).
- Redesign tokens compiled into the shipped CSS: obsidian `--background: oklch(14.5% .014 285)`, ember `--primary: oklch(79% .14 65)`, plus `glass-card`, `page-shell`, `page-header`, `brand-mark`, `btn-ember`, `nav-indicator`.
- All 8 feature routes present in the bundle: marketplace, my-skills, builder, community, analytics, copy, settings, notifications.
- `cap sync` output matches `dist/` exactly (only Capacitor's empty `cordova.js` stubs differ).
- Production build proof: one JS entry (`index-B83LUFMP.js`) + one lazily-imported React chunk, one CSS entry, minified (150 kB longest line), no `import.meta.env`, no Vite dev client/HMR, no source maps, no React development build.
- Native chrome: status/navigation bar and adaptive-icon background all `#090910`, matching the web dark theme.

## QA agent — independent APK audit

`scripts/qa-apk.mjs` (`npm run qa:apk`) audited the shipped artifact, not the source.

| Result | Value |
| --- | --- |
| Checks | **42/43 passed** |
| High findings | **0** |
| Medium findings | **1** (splash artwork) |
| Exit code | 0 |

Agent coverage: ZIP integrity, signature schemes, zipalign, badging (id/label/version/minSdk/targetSdk/permissions), packaged Capacitor config, byte parity with `dist/`, cap-sync freshness, single-entry bundle, minification, closed palette parity (Web/PWA/native/adaptive icon), route presence, dev-artifact absence, universal-APK check, minSdk-vs-device check, and install-environment classification.

## Web QA (same final tree)

| Suite | Result |
| --- | --- |
| `npm run verify` | **236/236 tests** (32 files), ESLint clean, tsc clean, contrast 0 failures, build OK |
| `npm run build:pages` | **34/34** checks at base `/SKILLFORGE-PRO/` |
| `qa:agent --base=/SKILLFORGE-PRO/` | **15/15 routes**, 7/7 assets, 48 render passes, **0 findings** |

## Issues found and fixed this round

1. **Adaptive launcher icon background used the old navy** `#0F1222` — `res/values/ic_launcher_background.xml` now `#090910`, matching theme, status bar and web. Rebuilt and verified in the packaged resource table.
2. **Agent correctness defects** (found by running it, not by reading it): the icon check compared `090910` to `#090910`; the chunk check assumed all chunks appear in `index.html`; the minification check used a line-count heuristic that misreads Vite's code-split output. All three rewritten and re-run.
3. **Install-failure investigation completed** — see below. No APK-side defect exists.

## Install failure — root cause

**Classification: device restriction, not APK configuration.**

Evidence, all executed:
- `pm install -r -t app-debug.apk` → `SecurityException: You either need MANAGE_USERS or CREATE_USERS permission to: query users`.
- `pm list users` / `cmd package resolve-activity` → `Permission Denial … requires INTERACT_ACROSS_USERS_FULL`.
- `am start -a android.intent.action.VIEW -d file://…/app-debug.apk` → `Permission Denial: package=com.android.shell does not belong to uid=10202`.
- Caller is `uid=10202(u0_a202)`, SELinux context `untrusted_app`; no `adb` binary; device API 33, `arm64-v8a`.
- APK side is clean: valid v2 signature, no debug-only manifest requirements, minSdk 24 ≤ API 33, no native libs, 4-byte aligned, INTERNET-only permissions.

The app was **not installed and not launched**, and this report does not claim otherwise.

## Remaining bugs / open items

1. **Splash artwork still old-brand** — all 11 `splash.png` variants start with `#0b1020`; launcher foreground and legacy icons still use indigo `#6366f1`. Needs design assets; not derivable from colour mapping.
2. **Release signing absent** — no keystore; the shipped APK is debug-signed and `debuggable=true`.
3. **OG image** (`public/og-cover.*`) still the old palette.
4. **GitHub Pages ignores `_headers` / `_redirects`** — `dist/404.html` is the SPA fallback (pre-existing).

## Android compatibility

- minSdk 24 (Android 7) → targetSdk 36; runs on the probed API 33 device by manifest rules.
- No native libraries, so no ABI filter can exclude a device.
- Edge-to-edge safe: `viewport-fit=cover` intentionally absent; Capacitor 8 `SystemBars` pads the WebView natively, and packaged CSS contains no conflicting safe-area dependency.
- Native shell (manifest, styles, MainActivity, FileProvider) is identical to the official Capacitor 8.6.3 template except the brand colours and package name.

## Deployment status

**Not deployed.** `https://yoredream03-ux.github.io/SKILLFORGE-PRO/` still serves the old design.
`dist/` is gitignored; the Pages artifact is rebuilt by `.github/workflows/deploy-pages.yml` (`npm run build:pages`) on push to `main`. 40 files changed/untracked, nothing staged.

## Exact next steps

1. Replace splash/launcher artwork (11 PNGs + foreground) with the obsidian/ember design.
2. `git add -A && git commit` the redesign + agent + native fixes; review the diff.
3. `git push origin main` → Pages workflow builds `build:pages` and deploys.
4. After the workflow completes, load the live URL and confirm the new design (hard gate; do not announce before this).
5. On a device: install `app-debug.apk` manually (system installer prompt) and smoke-test all 8 routes, then verify 360/768/1280 px and RTL.
6. Generate a release keystore and `assembleRelease` when Play Store distribution is planned.
