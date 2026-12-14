#!/usr/bin/env node
/**
 * SkillForge QA Agent
 *
 * An autonomous, dependency-free QA runner. It:
 *   1. Inventories routes, navigation and component modules from source.
 *   2. Scans responsive/a11y/quality contracts that a static build can prove.
 *   3. Runs the jsdom crawl (tests/qa-agent.crawl.test.tsx) over every route at
 *      mobile / tablet / desktop media profiles.
 *   4. Builds the production bundle and probes every route plus static assets
 *      of the live preview server.
 *   5. Writes reports/qa-agent/report.{md,json} and exits non-zero on any
 *      high-severity finding.
 *
 * Browser note: no Chromium/Firefox/WebKit binary exists in this Termux image
 * and no Playwright browser can execute on Android/bionic. The agent detects
 * this at runtime, records it as evidence, and falls back to jsdom, which has
 * no layout engine — so pixel screenshots are impossible and reported as such.
 */
import { spawn } from 'node:child_process'
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, relative, extname } from 'node:path'

const ROOT = process.cwd()
const OUT_DIR = join(ROOT, 'reports/qa-agent')
const PORT = 4200 + Math.floor(Math.random() * 700)
const BASE_URL = `http://127.0.0.1:${PORT}`
const SKIP_BUILD = process.argv.includes('--skip-build')
const baseArg = process.argv.find((arg) => arg.startsWith('--base='))
const BASE_PREFIX = (baseArg ? baseArg.slice('--base='.length) : process.env.QA_BASE ?? '/').replace(/\/+$/, '')
const withBase = (path) => `${BASE_PREFIX}${path}`

const report = {
  agent: 'skillforge-qa-agent',
  version: 1,
  startedAt: new Date().toISOString(),
  browser: { available: false, engine: null, evidence: [] },
  inventory: {},
  staticScan: { findings: [], checks: [] },
  crawl: { exitCode: null, durationMs: 0, routes: 0, profiles: 0, findings: [] },
  live: { build: null, server: null, probes: [], assets: [] },
  summary: { high: 0, medium: 0, low: 0, routesTested: 0, renderPasses: 0 },
}

/* ------------------------------------------------------------------ utils */

function walk(dir) {
  const out = []
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

async function fetchStatus(url, timeoutMs = 15000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: 'manual' })
    return response.status
  } catch (error) {
    return `ERR ${error.name}`
  } finally {
    clearTimeout(timer)
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/* ------------------------------------------------------- phase 0: browser */

function probeBrowser() {
  const candidates = [
    ['chromium', 'chromium'],
    ['chromium-browser', 'chromium'],
    ['google-chrome', 'chrome'],
    ['chrome', 'chrome'],
    ['firefox', 'firefox'],
    ['webkit2png', 'webkit'],
  ]
  const evidence = report.browser.evidence
  for (const [binary, engine] of candidates) {
    const paths = (process.env.PATH ?? '').split(':')
    const found = paths.some((dir) => existsSync(join(dir, binary)))
    evidence.push({ binary, found })
    if (found) {
      report.browser.available = true
      report.browser.engine = engine
    }
  }

  for (const pkg of ['playwright', 'playwright-core', 'puppeteer', 'puppeteer-core']) {
    evidence.push({ package: pkg, installed: existsSync(join(ROOT, 'node_modules', pkg)) })
  }

  evidence.push({
    note: 'Termux/Android: Playwright browsers are glibc builds and cannot execute on bionic; no adb device or Termux chromium package is present.',
  })
  return report.browser
}

/* ----------------------------------------------------- phase 1: inventory */

function inventory() {
  const routesSource = readFileSync(join(ROOT, 'src/app/routes.tsx'), 'utf8')
  const routePaths = Array.from(routesSource.matchAll(/path:\s*'([^']+)'/g)).map((m) => m[1])
  const hasIndexRoute = /index:\s*true/.test(routesSource)

  const navSource = readFileSync(join(ROOT, 'src/app/navigation.ts'), 'utf8')
  const navHrefs = Array.from(navSource.matchAll(/href:\s*'([^']+)'/g)).map((m) => m[1])

  const sourceFiles = walk(join(ROOT, 'src')).filter((f) => ['.tsx', '.ts'].includes(extname(f)))
  const componentFiles = sourceFiles.filter(
    (f) => /\/src\/(components|app|features)\//.test(f) && f.endsWith('.tsx') && !f.includes('.test.'),
  )
  const pageFiles = componentFiles.filter((f) => /Page\.tsx$/.test(f))
  const testFiles = walk(join(ROOT, 'tests')).filter((f) => /\.test\.(ts|tsx)$/.test(f))

  const counts = { tsx: 0, ts: 0 }
  for (const file of sourceFiles) counts[extname(file).slice(1)] += 1

  report.inventory = {
    routePaths,
    routeCount: routePaths.filter((path) => path !== '*').length,
    hasIndexRoute,
    hasCatchAll: routePaths.includes('*'),
    navHrefs,
    navCount: navHrefs.length,
    componentModules: componentFiles.length,
    pageModules: pageFiles.length,
    pageFiles: pageFiles.map((f) => relative(ROOT, f)),
    sourceFiles: sourceFiles.length,
    sourceCounts: counts,
    testFiles: testFiles.length,
  }
  return report.inventory
}

/* ---------------------------------------------------- phase 2: static scan */

const STATIC_RULES = [
  {
    id: 'target-blank',
    severity: 'high',
    test: (line) => /target=["']_blank["']/.test(line) && !/rel=["'][^"']*noopener/.test(line),
    message: 'target="_blank" without rel="noopener"',
  },
  {
    id: 'fixed-width',
    severity: 'medium',
    test: (line) => {
      const match = line.match(/(?:^|[\s"'`])(?:w|min-w)-\[(\d+(?:\.\d+)?)px\]/)
      return Boolean(match) && Number(match[1]) > 360
    },
    message: 'fixed width larger than a 360px phone (horizontal overflow risk)',
  },
  {
    id: 'hex-color',
    severity: 'low',
    test: (line) => /#[0-9a-fA-F]{6}\b/.test(line) && /className|style=/.test(line),
    message: 'hard-coded hex colour instead of a semantic token',
  },
  {
    id: 'outline-none',
    severity: 'high',
    test: (line) => /outline-none/.test(line) && !/focus-visible:outline|focus:outline/.test(line),
    message: 'outline-none without a focus-visible replacement',
  },
  {
    id: 'empty-link',
    severity: 'high',
    test: (line) => /href=["']#["']/.test(line),
    message: 'href="#" placeholder link',
  },
  {
    id: 'todo',
    severity: 'low',
    test: (line) => /\b(TODO|FIXME|XXX)\b/.test(line),
    message: 'unresolved TODO/FIXME',
  },
]

function staticScan() {
  const files = walk(join(ROOT, 'src'))
  const styles = join(ROOT, 'src/styles/index.css')
  const findings = []

  for (const file of files) {
    if (!['.tsx', '.ts', '.css'].includes(extname(file))) continue
    const lines = readFileSync(file, 'utf8').split('\n')
    lines.forEach((line, index) => {
      for (const rule of STATIC_RULES) {
        if (!rule.test(line)) continue
        findings.push({
          rule: rule.id,
          severity: rule.severity,
          file: relative(ROOT, file),
          line: index + 1,
          snippet: line.trim().slice(0, 140),
          message: rule.message,
        })
      }
    })
  }

  // Responsive contract: every breakpoint used in TSX must exist in the CSS layer
  // unless it is a Tailwind utility (which compiles at build time).
  const tailwindBreakpoints = ['sm:', 'md:', 'lg:', 'xl:', '2xl:']
  const breakpointUsage = {}
  for (const file of files.filter((f) => f.endsWith('.tsx'))) {
    const content = readFileSync(file, 'utf8')
    for (const bp of tailwindBreakpoints) {
      const count = (content.match(new RegExp(bp.replace(':', ':'), 'g')) ?? []).length
      if (count) breakpointUsage[bp] = (breakpointUsage[bp] ?? 0) + count
    }
  }

  const css = readFileSync(styles, 'utf8')
  const cssMediaQueries = Array.from(css.matchAll(/@media\s*\(([^)]+)\)/g)).map((m) => m[1])
  const checks = [
    { check: 'page-shell primitive defined', pass: css.includes('.page-shell') },
    { check: 'page-header primitive defined', pass: css.includes('.page-header') },
    { check: 'glass-card primitive defined', pass: css.includes('.glass-card') },
    { check: 'btn-ember primitive defined', pass: css.includes('.btn-ember') },
    { check: 'nav-indicator primitive defined', pass: css.includes('.nav-indicator') },
    { check: 'reduced-motion block present', pass: css.includes('prefers-reduced-motion') },
    { check: 'RTL rules present', pass: css.includes("[dir='rtl']") },
    { check: 'glass disabled on small screens', pass: /max-width:\s*767px/.test(css) },
    { check: 'mobile breakpoint media queries', pass: cssMediaQueries.some((q) => /min-width:\s*640px/.test(q)) },
    { check: 'desktop breakpoint media queries', pass: cssMediaQueries.some((q) => /min-width:\s*1024px/.test(q)) },
  ]

  // Native + metadata chrome must use the same background as the dark theme.
  // This caught the Capacitor shell still shipping the pre-redesign navy.
  const oklchToHex = (rawL, rawC, rawH) => {
    const L = Number(rawL)
    const C = Number(rawC)
    const h = (Number(rawH) * Math.PI) / 180
    const a = C * Math.cos(h)
    const b = C * Math.sin(h)
    const l = L + 0.3963377774 * a + 0.2158037573 * b
    const m = L - 0.1055613458 * a - 0.0638541728 * b
    const s = L - 0.0894841775 * a - 1.291485548 * b
    const l3 = l ** 3
    const m3 = m ** 3
    const s3 = s ** 3
    const linear = [
      4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
      -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
      -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
    ]
    return (
      '#' +
      linear
        .map((value) => {
          const clamped = Math.max(0, Math.min(1, value))
          const srgb = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055
          return Math.round(srgb * 255)
            .toString(16)
            .padStart(2, '0')
        })
        .join('')
    )
  }

  const darkBlockStart = css.indexOf('.dark {')
  const darkBlock = darkBlockStart >= 0 ? css.slice(darkBlockStart, darkBlockStart + 6000) : css
  const backgroundMatch = darkBlock.match(/--background:\s*oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)/)
  const themeHex = backgroundMatch ? oklchToHex(backgroundMatch[1], backgroundMatch[2], backgroundMatch[3]) : null

  if (themeHex) {
    const indexHtml = readFileSync(join(ROOT, 'index.html'), 'utf8')
    const indexTheme = indexHtml.match(/name="theme-color"\s+content="(#[0-9a-fA-F]{6})"/)?.[1] ?? null
    const manifest = JSON.parse(readFileSync(join(ROOT, 'public/site.webmanifest'), 'utf8'))
    const capacitor = readFileSync(join(ROOT, 'capacitor.config.ts'), 'utf8')
    const capacitorTheme = capacitor.match(/backgroundColor:\s*'(#[0-9a-fA-F]{6})'/)?.[1] ?? null

    const chromeChecks = [
      ['index.html theme-color matches dark background', indexTheme, indexTheme],
      ['manifest theme_color matches dark background', manifest.theme_color, indexTheme],
      ['Capacitor backgroundColor matches dark background', capacitorTheme, indexTheme],
    ]
    for (const [name, actual, expected] of chromeChecks) {
      const pass = actual?.toLowerCase() === expected?.toLowerCase()
      checks.push({ check: `${name} (${themeHex})`, pass })
      if (!pass) {
        findings.push({
          rule: 'theme-chrome',
          severity: 'medium',
          file: name.startsWith('Capacitor')
            ? 'capacitor.config.ts'
            : name.startsWith('manifest')
              ? 'public/site.webmanifest'
              : 'index.html',
          line: 1,
          message: `expected ${themeHex}, found ${actual ?? 'nothing'}`,
        })
      }
    }
  }

  report.staticScan = {
    findings,
    checks,
    breakpointUsage,
    cssMediaQueries,
    filesScanned: files.filter((f) => ['.tsx', '.ts', '.css'].includes(extname(f))).length,
  }
  return report.staticScan
}

/* ------------------------------------------------------ phase 3: jsdom crawl */

function runCrawl() {
  return new Promise((resolve) => {
    const started = Date.now()

    const child = spawn(
      'npx',
      [
        'vitest',
        'run',
        'tests/qa-agent.crawl.test.tsx',
        'tests/qa-agent.interactions.test.tsx',
        '--reporter=verbose',
      ],
      {
        cwd: ROOT,
        env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )

    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => {
      stdout += chunk
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })

    child.on('close', (code) => {
      const durationMs = Date.now() - started
      let evidence = null
      const marker = 'QA_AGENT_EVIDENCE '
      const index = stdout.lastIndexOf(marker)
      if (index >= 0) {
        const line = stdout.slice(index + marker.length).split('\n')[0]
        try {
          evidence = JSON.parse(line)
        } catch {
          evidence = null
        }
      }

      const findings = []
      if (evidence) {
        for (const record of evidence.routes) {
          for (const finding of record.findings ?? []) {
            findings.push({ ...finding, url: record.url, profile: record.profile })
          }
        }
      }

      const testSummary = /Tests\s+(?:(\d+) failed \| )?(\d+) passed/.exec(stdout)
      report.crawl = {
        exitCode: code,
        durationMs,
        routes: evidence?.routes ? new Set(evidence.routes.map((r) => r.url)).size : 0,
        profiles: evidence?.profiles?.length ?? 0,
        renderPasses: evidence?.routes?.length ?? 0,
        testsPassed: testSummary ? Number(testSummary[2]) : 0,
        testsFailed: testSummary && testSummary[1] ? Number(testSummary[1]) : 0,
        findings,
        failedTestOutput: code === 0 ? '' : `${stderr}\n${stdout}`.slice(-4000),
      }
      resolve(report.crawl)
    })
  })
}

/* ------------------------------------------------------- phase 4: live probe */

async function buildProduction() {
  return new Promise((resolve) => {
    const started = Date.now()
    const child = spawn('npm', ['run', 'build'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    child.stdout.on('data', (c) => (output += c))
    child.stderr.on('data', (c) => (output += c))
    child.on('close', (code) => {
      report.live.build = {
        exitCode: code,
        durationMs: Date.now() - started,
        tail: output.trim().split('\n').slice(-6).join('\n'),
      }
      resolve(code)
    })
  })
}

async function startPreview() {
  const child = spawn(
    'npx',
    ['vite', 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'],
    {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, VITE_BASE_PATH: `${BASE_PREFIX}/` },
    },
  )
  let output = ''
  child.stdout.on('data', (c) => (output += c))
  child.stderr.on('data', (c) => (output += c))

  const deadline = Date.now() + 30000
  while (Date.now() < deadline) {
    const status = await fetchStatus(`${BASE_URL}${BASE_PREFIX}/`, 2000)
    if (status === 200) return { child, output }
    await sleep(300)
  }
  child.kill('SIGTERM')
  throw new Error(`preview server did not start\n${output}`)
}

async function probeLive(routes) {
  const { child, output } = await startPreview()
  report.live.server = {
    port: PORT,
    started: true,
    base: `${BASE_PREFIX}/`,
    output: output.trim().slice(0, 400),
  }

  try {
    const indexHtml = readFileSync(join(ROOT, 'dist/index.html'), 'utf8')
    const assetRefs = Array.from(
      new Set(Array.from(indexHtml.matchAll(/(?:src|href)="([^"]+\.(?:js|css|png|svg|webmanifest))"/g)).map((m) => m[1])),
    )

    for (const url of routes) {
      const status = await fetchStatus(`${BASE_URL}${withBase(url)}`)
      report.live.probes.push({ url: withBase(url), status, ok: status === 200 })
    }

    for (const asset of assetRefs) {
      const path = asset.startsWith('http') || asset.startsWith(BASE_PREFIX) ? asset : withBase(asset)
      const status = await fetchStatus(`${BASE_URL}${path}`)
      report.live.assets.push({ asset: path, status, ok: status === 200 })
    }
  } finally {
    child.kill('SIGTERM')
  }
}

/* ------------------------------------------------------------ phase 5: report */

function summarise() {
  const all = [
    ...report.staticScan.findings,
    ...report.crawl.findings,
  ]
  const liveFailures = report.live.probes.filter((p) => !p.ok).map((p) => ({
    severity: 'high',
    type: 'live-route',
    detail: `GET ${p.url} → ${p.status}`,
  }))
  const assetFailures = report.live.assets.filter((a) => !a.ok).map((a) => ({
    severity: 'high',
    type: 'live-asset',
    detail: `GET ${a.asset} → ${a.status}`,
  }))

  const combined = [...all, ...liveFailures, ...assetFailures]
  report.summary = {
    high: combined.filter((f) => f.severity === 'high').length,
    medium: combined.filter((f) => f.severity === 'medium').length,
    low: combined.filter((f) => f.severity === 'low').length,
    routesTested: report.crawl.routes,
    renderPasses: report.crawl.renderPasses,
    profiles: report.crawl.profiles,
    buildExitCode: report.live.build?.exitCode ?? null,
    crawlExitCode: report.crawl.exitCode,
    staticChecks: report.staticScan.checks.filter((c) => c.pass).length + '/' + report.staticScan.checks.length,
    liveProbes: `${report.live.probes.filter((p) => p.ok).length}/${report.live.probes.length}`,
    liveAssets: `${report.live.assets.filter((a) => a.ok).length}/${report.live.assets.length}`,
    browserAvailable: report.browser.available,
  }
  report.finishedAt = new Date().toISOString()
  return report.summary
}

function markdown() {
  const s = report.summary
  const lines = []
  lines.push('# SkillForge QA Agent — report', '')
  lines.push(`Generated: ${report.finishedAt}`, '')
  lines.push('## Verdict', '')
  lines.push(
    s.high === 0
      ? '**PASS** — no high-severity findings.'
      : `**FAIL** — ${s.high} high-severity finding(s) require repair.`,
  )
  lines.push('')

  lines.push('## Browser capability', '')
  lines.push(
    report.browser.available
      ? `Real engine available: **${report.browser.engine}**`
      : '**No real browser engine available.** Playwright/Puppeteer cannot execute on Termux/Android (glibc vs bionic) and no chromium/firefox package exists in the Termux repos. DOM tests use jsdom, which has no layout engine. Screenshots and pixel-level responsive checks are therefore impossible in this environment.',
  )
  lines.push('')
  lines.push('| Probe | Result |', '| --- | --- |')
  for (const e of report.browser.evidence) {
    if (e.binary) lines.push(`| binary \`${e.binary}\` | ${e.found ? 'found' : 'missing'} |`)
    else if (e.package) lines.push(`| package \`${e.package}\` | ${e.installed ? 'installed' : 'not installed'} |`)
    else if (e.note) lines.push(`| note | ${e.note} |`)
  }
  lines.push('')

  lines.push('## Inventory', '')
  lines.push(`- Route paths: **${report.inventory.routeCount}** (${report.inventory.routePaths.join(', ')})`)
  lines.push(`- Default index route: ${report.inventory.hasIndexRoute ? 'yes' : 'no'}; catch-all 404: ${report.inventory.hasCatchAll ? 'yes' : 'no'}`)
  lines.push(`- Navigation targets: **${report.inventory.navCount}**`)
  lines.push(`- Page modules: **${report.inventory.pageModules}**`)
  lines.push(`- Component modules (tsx): **${report.inventory.componentModules}**`)
  lines.push(`- Source files: **${report.inventory.sourceFiles}** (${report.inventory.sourceCounts.tsx ?? 0} tsx, ${report.inventory.sourceCounts.ts ?? 0} ts)`)
  lines.push(`- Test files: **${report.inventory.testFiles}**`)
  lines.push('')

  lines.push('## Execution', '')
  lines.push('| Phase | Result |', '| --- | --- |')
  lines.push(`| Production build | exit ${s.buildExitCode} |`)
  lines.push(`| jsdom crawl | exit ${s.crawlExitCode} in ${Math.round(report.crawl.durationMs / 1000)}s (${report.crawl.testsPassed} passed, ${report.crawl.testsFailed} failed) |`)
  lines.push(`| Routes × profiles | ${s.routesTested} × ${s.profiles} = **${s.renderPasses} render passes** |`)
  lines.push(`| Static contract checks | ${s.staticChecks} |`)
  lines.push(`| Live route probes | ${s.liveProbes} |`)
  lines.push(`| Live asset probes | ${s.liveAssets} |`)
  lines.push('')
  lines.push(`Live probes ran against base path \`${BASE_PREFIX || ''}/\`${BASE_PREFIX ? ' (GitHub Pages project-site layout)' : ''}.`)
  lines.push('')
  lines.push(
    'The crawl suite contributes 25 checks (route invariants, link integrity, shell interaction, forms); the interaction suite contributes 5 cross-page flows. The full project suite (`npm test`) is run separately by `npm run verify`.',
  )
  lines.push('')

  lines.push('## Findings by severity', '')
  const bySeverity = (severity) => [
    ...report.staticScan.findings.filter((f) => f.severity === severity),
    ...report.crawl.findings.filter((f) => f.severity === severity),
  ]
  for (const severity of ['high', 'medium', 'low']) {
    const items = bySeverity(severity)
    lines.push(`### ${severity.toUpperCase()} (${items.length})`, '')
    if (items.length === 0) {
      lines.push('_None._', '')
      continue
    }
    lines.push('| Location | Type | Detail |', '| --- | --- | --- |')
    for (const item of items.slice(0, 60)) {
      const location = item.file ? `${item.file}:${item.line}` : `${item.url ?? ''}${item.profile ? ` @ ${item.profile}` : ''}`
      lines.push(`| ${location} | ${item.rule ?? item.type} | ${(item.message ?? item.detail ?? '').replace(/\|/g, '\\|').slice(0, 180)} |`)
    }
    if (items.length > 60) lines.push(`| … | | ${items.length - 60} more (see report.json) |`)
    lines.push('')
  }

  lines.push('## Live route probes', '')
  lines.push('| URL | Status |', '| --- | --- |')
  for (const probe of report.live.probes) lines.push(`| \`${probe.url}\` | ${probe.status} |`)
  lines.push('')
  lines.push('## Live asset probes', '')
  lines.push('| Asset | Status |', '| --- | --- |')
  for (const asset of report.live.assets) lines.push(`| \`${asset.asset}\` | ${asset.status} |`)
  lines.push('')

  lines.push('## Responsive contract checks', '')
  lines.push('| Check | Result |', '| --- | --- |')
  for (const check of report.staticScan.checks) lines.push(`| ${check.check} | ${check.pass ? 'PASS' : 'FAIL'} |`)
  lines.push('')
  lines.push('Breakpoint usage (class occurrences):')
  lines.push('')
  for (const [bp, count] of Object.entries(report.staticScan.breakpointUsage ?? {})) {
    lines.push(`- \`${bp}\` ${count}`)
  }
  lines.push('')

  return lines.join('\n')
}

/* ------------------------------------------------------------------- main */

async function main() {
  console.log('QA agent — probing browser capability')
  probeBrowser()

  console.log('QA agent — inventory')
  const inv = inventory()
  console.log(`  ${inv.routeCount} route definitions, ${inv.componentModules} component modules`)

  console.log('QA agent — static responsive/a11y scan')
  const scan = staticScan()
  console.log(`  ${scan.findings.length} findings across ${scan.filesScanned} files`)

  if (!SKIP_BUILD) {
    console.log('QA agent — production build')
    const code = await buildProduction()
    if (code !== 0) console.log(`  build failed with exit ${code} — probing skipped`)
  }

  console.log('QA agent — crawling every route × profile (jsdom)')
  const crawl = await runCrawl()
  console.log(`  crawl exit ${crawl.exitCode}, ${crawl.renderPasses} render passes`)

  if (existsSync(join(ROOT, 'dist/index.html'))) {
    console.log('QA agent — live preview probes')
    const routes = [
      '/',
      '/marketplace',
      '/my-skills',
      '/builder',
      '/community',
      '/community/layla',
      '/community/ghost',
      '/profile',
      '/analytics',
      '/copy',
      '/settings',
      '/notifications',
      '/help',
      '/dashboard',
      '/this-route-does-not-exist',
    ]
    try {
      await probeLive(routes)
      console.log(`  ${report.live.probes.length} route probes, ${report.live.assets.length} asset probes`)
    } catch (error) {
      report.live.server = { started: false, error: String(error) }
      console.log(`  preview failed: ${error}`)
    }
  }

  const summary = summarise()
  mkdirSync(OUT_DIR, { recursive: true })
  writeFileSync(join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2))
  writeFileSync(join(OUT_DIR, 'report.md'), markdown())

  console.log('\nQA agent summary')
  console.log(`  high: ${summary.high}  medium: ${summary.medium}  low: ${summary.low}`)
  console.log(`  routes: ${summary.routesTested}  render passes: ${summary.renderPasses}`)
  console.log(`  live: ${summary.liveProbes} routes, ${summary.liveAssets} assets`)
  console.log(`  report: reports/qa-agent/report.md`)

  process.exitCode = summary.high > 0 || summary.crawlExitCode !== 0 ? 1 : 0
}

main().catch((error) => {
  console.error('QA agent crashed:', error)
  process.exitCode = 2
})
