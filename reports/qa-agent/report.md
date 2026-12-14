# SkillForge QA Agent — report

Generated: 2026-12-14T14:32:40.960Z

## Verdict

**PASS** — no high-severity findings.

## Browser capability

**No real browser engine available.** Playwright/Puppeteer cannot execute on Termux/Android (glibc vs bionic) and no chromium/firefox package exists in the Termux repos. DOM tests use jsdom, which has no layout engine. Screenshots and pixel-level responsive checks are therefore impossible in this environment.

| Probe | Result |
| --- | --- |
| binary `chromium` | missing |
| binary `chromium-browser` | missing |
| binary `google-chrome` | missing |
| binary `chrome` | missing |
| binary `firefox` | missing |
| binary `webkit2png` | missing |
| package `playwright` | not installed |
| package `playwright-core` | not installed |
| package `puppeteer` | not installed |
| package `puppeteer-core` | not installed |
| note | Termux/Android: Playwright browsers are glibc builds and cannot execute on bionic; no adb device or Termux chromium package is present. |

## Inventory

- Route paths: **13** (/, marketplace, my-skills, builder, community, community/:profileId, analytics, copy, settings, profile, notifications, help, dashboard, *)
- Default index route: yes; catch-all 404: yes
- Navigation targets: **11**
- Page modules: **9**
- Component modules (tsx): **60**
- Source files: **132** (72 tsx, 60 ts)
- Test files: **32**

## Execution

| Phase | Result |
| --- | --- |
| Production build | exit null |
| jsdom crawl | exit 0 in 44s (30 passed, 0 failed) |
| Routes × profiles | 16 × 3 = **48 render passes** |
| Static contract checks | 13/13 |
| Live route probes | 15/15 |
| Live asset probes | 7/7 |

Live probes ran against base path `/SKILLFORGE-PRO/` (GitHub Pages project-site layout).

The crawl suite contributes 25 checks (route invariants, link integrity, shell interaction, forms); the interaction suite contributes 5 cross-page flows. The full project suite (`npm test`) is run separately by `npm run verify`.

## Findings by severity

### HIGH (0)

_None._

### MEDIUM (0)

_None._

### LOW (0)

_None._

## Live route probes

| URL | Status |
| --- | --- |
| `/SKILLFORGE-PRO/` | 200 |
| `/SKILLFORGE-PRO/marketplace` | 200 |
| `/SKILLFORGE-PRO/my-skills` | 200 |
| `/SKILLFORGE-PRO/builder` | 200 |
| `/SKILLFORGE-PRO/community` | 200 |
| `/SKILLFORGE-PRO/community/layla` | 200 |
| `/SKILLFORGE-PRO/community/ghost` | 200 |
| `/SKILLFORGE-PRO/profile` | 200 |
| `/SKILLFORGE-PRO/analytics` | 200 |
| `/SKILLFORGE-PRO/copy` | 200 |
| `/SKILLFORGE-PRO/settings` | 200 |
| `/SKILLFORGE-PRO/notifications` | 200 |
| `/SKILLFORGE-PRO/help` | 200 |
| `/SKILLFORGE-PRO/dashboard` | 200 |
| `/SKILLFORGE-PRO/this-route-does-not-exist` | 200 |

## Live asset probes

| Asset | Status |
| --- | --- |
| `/SKILLFORGE-PRO/favicon.svg` | 200 |
| `/SKILLFORGE-PRO/favicon-32.png` | 200 |
| `/SKILLFORGE-PRO/apple-touch-icon.png` | 200 |
| `/SKILLFORGE-PRO/site.webmanifest` | 200 |
| `/SKILLFORGE-PRO/assets/index-pqT4bMJG.js` | 200 |
| `/SKILLFORGE-PRO/assets/react-DuDmV8eO.js` | 200 |
| `/SKILLFORGE-PRO/assets/index-DrsPTz8N.css` | 200 |

## Responsive contract checks

| Check | Result |
| --- | --- |
| page-shell primitive defined | PASS |
| page-header primitive defined | PASS |
| glass-card primitive defined | PASS |
| btn-ember primitive defined | PASS |
| nav-indicator primitive defined | PASS |
| reduced-motion block present | PASS |
| RTL rules present | PASS |
| glass disabled on small screens | PASS |
| mobile breakpoint media queries | PASS |
| desktop breakpoint media queries | PASS |
| index.html theme-color matches dark background (#090910) | PASS |
| manifest theme_color matches dark background (#090910) | PASS |
| Capacitor backgroundColor matches dark background (#090910) | PASS |

Breakpoint usage (class occurrences):

- `sm:` 104
- `lg:` 30
- `md:` 13
- `xl:` 8
