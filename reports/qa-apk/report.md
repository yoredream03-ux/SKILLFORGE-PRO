# SkillForge APK QA — report

Generated: 2026-12-14T14:33:14.452Z

**Verdict:** PASS — 43/43 checks passed.

## Artifact

- Path: `android/app/build/outputs/apk/debug/app-debug.apk`
- Size: 4.70 MB
- SHA-256: `9ee0a12b6a24614a85ab5c9c9980fd014477963bf0299e3d8eeecf22325b8df7`
- Package: `com.skillforge.os` 1.0 (1)
- SDK: min 24 / target 36
- Signature: C=US, O=Android, CN=Android Debug

## Build status

- Build type: **debug (debuggable=true)**
- Signature schemes: v2 (minSdk 24 accepts v2+)
- Sync freshness: `cap sync` output matches `dist/` 
- Entry bundle: `index-B83LUFMP.js` + `index-DrsPTz8N.css`

## Android compatibility

- minSdk / targetSdk: 24 / 36
- Device probed by the agent: API 33, arm64-v8a
- Universal APK: no native libraries, so no ABI split can exclude a device
- Adaptive icon background: #090910 (web theme #090910)
- Splash artwork: current palette

## Install verification

- Installed and launched: **NO** — never claimed
- Classification: **device-restriction**
- The APK passes every installability check; the environment has no privileged installer path (uid 10202, no adb, `pm` denied).
- Evidence: java.lang.SecurityException: You either need MANAGE_USERS or CREATE_USERS permission to: query users

## Checks

| Check | Result | Detail |
| --- | --- | --- |
| APK archive integrity | PASS |  |
| APK signature verifies | PASS | C=US, O=Android, CN=Android Debug |
| APK is zipaligned (4-byte) | PASS |  |
| package id is com.skillforge.os | PASS | com.skillforge.os |
| app label is SkillForge OS | PASS | SkillForge OS |
| minSdk <= 26 (broad device support) | PASS | minSdk 24 |
| targetSdk is declared | PASS | targetSdk 36 |
| no unexpected runtime permissions | PASS | only INTERNET + generated receiver permission |
| INTERNET permission present | PASS |  |
| APK smaller than 50 MB | PASS | 4.70 MB |
| packaged web bundle is byte-identical to dist | PASS | 14/14 identical |
| every asset referenced by packaged index.html exists | PASS | 7 references resolve |
| Capacitor appId matches package | PASS | com.skillforge.os |
| Capacitor webDir is dist | PASS | dist |
| Capacitor uses https scheme | PASS | https |
| Capacitor blocks mixed content | PASS |  |
| native background matches web dark theme | PASS | apk #090910 vs web #090910 |
| status/navigation bars match web dark theme | PASS | #090910, #090910 |
| redesign obsidian background token | PASS |  |
| redesign ember primary token | PASS |  |
| glass-card primitive compiled | PASS |  |
| page-shell primitive compiled | PASS |  |
| ember button primitive compiled | PASS |  |
| no Vite dev client or HMR endpoint in bundle | PASS |  |
| no source maps shipped | PASS |  |
| no sourceMappingURL directive | PASS | bundle has no source map pointer |
| all app routes present in packaged bundle | PASS | 8 routes found |
| viewport declares device-width | PASS | width=device-width, initial-scale=1.0 |
| system-bar inset handling is safe | PASS | no viewport-fit=cover → Capacitor pads the WebView natively |
| adaptive + legacy launcher icons packaged | PASS | 20 icon files |
| cap sync output matches the web build (no stale native assets) | PASS | 14 files in sync |
| index.html references exactly one JS entry | PASS | index-B83LUFMP.js |
| index.html references exactly one CSS entry | PASS | index-DrsPTz8N.css |
| no stale JS chunks shipped | PASS | 2 chunk(s): index-B83LUFMP.js, react-DuDmV8eO.js |
| production bundle (no dev env references) | PASS |  |
| production bundle is minified | PASS | longest line 150108 chars |
| no React development build in bundle | PASS |  |
| adaptive icon background matches web dark theme | PASS | apk #090910 vs web #090910 |
| splash artwork uses the current palette | PASS | 11 splash PNGs current |
| universal APK (no ABI-filtered native libs) | PASS | 0 .so files |
| signature scheme accepted by minSdk 24+ | PASS | v2 |
| minSdk supported by this device | PASS | minSdk 24 <= device API 33 |
| APK versionName matches build.gradle | PASS | 1.0 vs 1.0 |

## Web ↔ Android bundle parity

Compared **14** files from `dist/` against `assets/public/` inside the APK.

- Identical: **14**
- Differing: none
- Missing: none

## Remaining notes

- Debug-signed with the Android debug keystore; a release keystore is still required for store distribution.
- Installation on a device cannot be automated from this shell (`pm` is permission-denied, no `adb`).
- The packaged app was not launched: no browser/WebView automation is available in this environment.
