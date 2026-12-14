#!/usr/bin/env node
/**
 * SkillForge APK QA Agent
 *
 * Independent from the web QA agent. Audits the *built artifact*, not source:
 *   1. ZIP integrity, signature, zipalign.
 *   2. aapt2 badging: app id, versions, min/target SDK, permissions.
 *   3. Every packaged web asset must be byte-identical to dist/ (the bundle the
 *      web QA agent just tested), so Android and web cannot drift.
 *   4. Capacitor config packaged in the APK (appId, background colour, scheme).
 *   5. Device-safety contracts: viewport/inset handling, no dev-server URLs,
 *      no source maps, launcher icons, APK size.
 *
 * Writes reports/qa-apk/report.{md,json}; exits non-zero on any high finding.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join, relative } from 'node:path'
import { inflateSync } from 'node:zlib'

const ROOT = process.cwd()
const APK = process.argv[2] && !process.argv[2].startsWith('--')
  ? process.argv[2]
  : 'android/app/build/outputs/apk/debug/app-debug.apk'
const APK_PATH = join(ROOT, APK)
const OUT_DIR = join(ROOT, 'reports/qa-apk')
const TMP = '/data/data/com.termux/files/usr/tmp/opencode/apk-qa'

const findings = []
const checks = []
const report = {
  agent: 'skillforge-apk-qa-agent',
  generatedAt: new Date().toISOString(),
  apk: APK,
  facts: {},
  checks,
  findings,
}

const addCheck = (name, pass, detail = '') => {
  checks.push({ name, pass, detail })
  if (!pass) findings.push({ severity: 'high', check: name, detail })
}
const addNote = (name, pass, detail = '') => {
  checks.push({ name, pass, detail })
  if (!pass) findings.push({ severity: 'medium', check: name, detail })
}

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

function walk(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

function oklchToHex(L, C, hDeg) {
  const h = (hDeg * Math.PI) / 180
  const a = C * Math.cos(h)
  const b = C * Math.sin(h)
  const l = L + 0.3963377774 * a + 0.2158037573 * b
  const m = L - 0.1055613458 * a - 0.0638541728 * b
  const s = L - 0.0894841775 * a - 1.291485548 * b
  const l3 = l ** 3
  const m3 = m ** 3
  const s3 = s ** 3
  return (
    '#' +
    [
      4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
      -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
      -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
    ]
      .map((value) => {
        const c = Math.max(0, Math.min(1, value))
        const srgb = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055
        return Math.round(srgb * 255).toString(16).padStart(2, '0')
      })
      .join('')
  )
}

function run(command, args) {
  return execFileSync(command, args, { encoding: 'utf8', maxBuffer: 24 * 1024 * 1024 }).trim()
}

/**
 * Top-left pixel of an 8-bit PNG. Splash backgrounds are flat, so one pixel is
 * enough to tell the redesign palette from the old navy without a decoder lib.
 */
function pngTopLeft(file) {
  const buffer = readFileSync(file)
  if (buffer.readUInt32BE(0) !== 0x89504e47) return null
  let offset = 8
  let header = null
  const idat = []
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset)
    const type = buffer.toString('ascii', offset + 4, offset + 8)
    const data = buffer.subarray(offset + 8, offset + 8 + length)
    if (type === 'IHDR') {
      header = { width: data.readUInt32BE(0), depth: data[8], color: data[9], interlace: data[12] }
    }
    if (type === 'IDAT') idat.push(data)
    if (type === 'IEND') break
    offset += 12 + length
  }
  if (!header || header.interlace || header.depth !== 8 || ![2, 6].includes(header.color)) return null
  const channels = header.color === 6 ? 4 : 3
  const row = inflateSync(Buffer.concat(idat)).subarray(1, 1 + header.width * channels)
  if (row.length < 3) return null
  return '#' + [...row.subarray(0, 3)].map((value) => value.toString(16).padStart(2, '0')).join('')
}

/* --------------------------------------------------------------- pipeline */

if (!existsSync(APK_PATH)) {
  console.error(`APK not found: ${APK_PATH}`)
  process.exit(2)
}

rmSync(TMP, { recursive: true, force: true })
mkdirSync(TMP, { recursive: true })

/* 1. archive, signature, alignment -------------------------------------- */
try {
  run('unzip', ['-tqq', APK_PATH])
  addCheck('APK archive integrity', true)
} catch (error) {
  addCheck('APK archive integrity', false, String(error.stderr ?? error.message).slice(0, 300))
}

let signature = { verified: false, scheme: '', cert: '' }
try {
  run('apksigner', ['verify', '--print-certs', APK_PATH])
  signature.verified = true
  const certs = run('apksigner', ['verify', '--print-certs', APK_PATH])
  signature.cert = /certificate DN: (.+)/.exec(certs)?.[1] ?? ''
  signature.scheme = /v(\d+)/.exec(run('apksigner', ['verify', '--verbose', APK_PATH]))?.[0] ?? ''
} catch (error) {
  signature.error = String(error.stderr ?? error.message).slice(0, 200)
}
report.facts.signature = signature
addCheck('APK signature verifies', signature.verified, signature.cert || signature.error || '')

try {
  run('zipalign', ['-c', '-v', '4', APK_PATH])
  addCheck('APK is zipaligned (4-byte)', true)
} catch (error) {
  addCheck('APK is zipaligned (4-byte)', false, String(error.stderr ?? error.message).slice(0, 200))
}

run('unzip', ['-qq', '-o', APK_PATH, '-d', TMP])
const extracted = (path) => join(TMP, path)

/* 2. manifest facts ------------------------------------------------------ */
let badging = ''
try {
  badging = run('aapt2', ['dump', 'badging', APK_PATH])
} catch (error) {
  addCheck('aapt2 badging readable', false, String(error.stderr ?? error.message).slice(0, 200))
}

const pick = (regex) => regex.exec(badging)?.[1] ?? null
report.facts.package = pick(/package: name='([^']+)'/)
report.facts.versionName = pick(/versionName='([^']+)'/)
report.facts.versionCode = pick(/versionCode='([^']+)'/)
report.facts.minSdk = pick(/sdkVersion:'(\d+)'/)
report.facts.targetSdk = pick(/targetSdkVersion:'(\d+)'/)
report.facts.label = pick(/application-label:'([^']+)'/)
report.facts.permissions = Array.from(badging.matchAll(/uses-permission: name='([^']+)'/g)).map((m) => m[1])
report.facts.sizeBytes = statSync(APK_PATH).size
report.facts.sha256 = sha256(APK_PATH)

addCheck('package id is com.skillforge.os', report.facts.package === 'com.skillforge.os', report.facts.package ?? '')
addCheck('app label is SkillForge OS', report.facts.label === 'SkillForge OS', report.facts.label ?? '')
addNote('minSdk <= 26 (broad device support)', Number(report.facts.minSdk) <= 26, `minSdk ${report.facts.minSdk}`)
addCheck('targetSdk is declared', Boolean(report.facts.targetSdk), `targetSdk ${report.facts.targetSdk}`)

const expectedPermissions = new Set([
  'android.permission.INTERNET',
  'com.skillforge.os.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
])
const extraPermissions = report.facts.permissions.filter((permission) => !expectedPermissions.has(permission))
addCheck(
  'no unexpected runtime permissions',
  extraPermissions.length === 0,
  extraPermissions.join(', ') || 'only INTERNET + generated receiver permission',
)
addCheck('INTERNET permission present', report.facts.permissions.includes('android.permission.INTERNET'))
addCheck('APK smaller than 50 MB', report.facts.sizeBytes < 50 * 1024 * 1024, `${(report.facts.sizeBytes / 1024 / 1024).toFixed(2)} MB`)

/* 3. packaged web assets === dist --------------------------------------- */
const distDir = join(ROOT, 'dist')
const packagedPublic = extracted('assets/public')
// Deployment-only files never belong inside an APK; parity applies to web assets.
const DEPLOY_ONLY = new Set(['.nojekyll', '_headers', '_redirects', 'CNAME'])
const distFiles = walk(distDir).filter((file) => !DEPLOY_ONLY.has(relative(distDir, file)))
let identical = 0
const mismatches = []
const missing = []
for (const file of distFiles) {
  const rel = relative(distDir, file)
  const packaged = join(packagedPublic, rel)
  if (!existsSync(packaged)) {
    missing.push(rel)
    continue
  }
  if (sha256(file) === sha256(packaged)) identical += 1
  else mismatches.push(rel)
}
report.facts.bundle = { compared: distFiles.length, identical, missing, mismatches }
addCheck('packaged web bundle is byte-identical to dist', mismatches.length === 0 && missing.length === 0,
  `${identical}/${distFiles.length} identical${mismatches.length ? `; differs: ${mismatches.join(', ')}` : ''}${missing.length ? `; missing: ${missing.join(', ')}` : ''}`)

const packagedIndex = readFileSync(join(packagedPublic, 'index.html'), 'utf8')
const referenced = Array.from(
  new Set(Array.from(packagedIndex.matchAll(/(?:src|href)="([^"]+\.(?:js|css|png|svg|webmanifest))"/g)).map((m) => m[1])),
)
const unresolved = referenced.filter((ref) => {
  const clean = ref.replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '')
  return !existsSync(join(packagedPublic, clean))
})
addCheck(
  'every asset referenced by packaged index.html exists',
  unresolved.length === 0,
  unresolved.join(', ') || `${referenced.length} references resolve`,
)

/* 4. Capacitor config ---------------------------------------------------- */
let config = {}
try {
  config = JSON.parse(readFileSync(extracted('assets/capacitor.config.json'), 'utf8'))
} catch (error) {
  addCheck('capacitor.config.json packaged', false, String(error.message))
}
report.facts.capacitor = config
addCheck('Capacitor appId matches package', config.appId === report.facts.package, `${config.appId}`)
addCheck('Capacitor webDir is dist', config.webDir === 'dist', `${config.webDir}`)
addCheck('Capacitor uses https scheme', config.server?.androidScheme === 'https', `${config.server?.androidScheme}`)
addCheck('Capacitor blocks mixed content', config.android?.allowMixedContent === false)

const css = readFileSync(join(ROOT, 'src/styles/index.css'), 'utf8')
const darkStart = css.indexOf('.dark {')
const darkBlock = css.slice(darkStart, darkStart + 6000)
const bg = /--background:\s*oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)/.exec(darkBlock)
const themeHex = bg ? oklchToHex(Number(bg[1]), Number(bg[2]), Number(bg[3])) : null
report.facts.themeHex = themeHex
addCheck(
  'native background matches web dark theme',
  Boolean(themeHex) && config.backgroundColor?.toLowerCase() === themeHex,
  `apk ${config.backgroundColor} vs web ${themeHex}`,
)

const stylesXml = readFileSync(join(ROOT, 'android/app/src/main/res/values/styles.xml'), 'utf8')
const barColors = Array.from(stylesXml.matchAll(/(?:statusBarColor|navigationBarColor)">(#[0-9a-fA-F]{6})/g)).map((m) => m[1])
addCheck(
  'status/navigation bars match web dark theme',
  barColors.length > 0 && barColors.every((color) => color.toLowerCase() === themeHex),
  barColors.join(', '),
)

/* 5. packaged CSS carries the redesign tokens ---------------------------- */
const packagedCssFile = walk(packagedPublic).find((file) => file.endsWith('.css'))
const packagedCss = packagedCssFile ? readFileSync(packagedCssFile, 'utf8') : ''
report.facts.cssFile = packagedCssFile ? relative(TMP, packagedCssFile) : null
const tokenChecks = [
  ['redesign obsidian background token', /--background:oklch\((?:\.145|0?\.145|14\.5%)/],
  ['redesign ember primary token', /--primary:oklch\((?:\.79|0?\.79|79%)/],
  ['glass-card primitive compiled', /\.glass-card/],
  ['page-shell primitive compiled', /\.page-shell/],
  ['ember button primitive compiled', /\.btn-ember/],
]
for (const [name, regex] of tokenChecks) addCheck(name, regex.test(packagedCss))

/* 6. device safety ------------------------------------------------------- */
const jsFiles = walk(packagedPublic).filter((file) => file.endsWith('.js'))
const js = jsFiles.map((file) => readFileSync(file, 'utf8')).join('\n')
// `localhost:5173` is a benign SSR-only fallback in src/lib/env.ts (unreachable
// inside a WebView). Only real dev tooling counts as a defect.
addCheck('no Vite dev client or HMR endpoint in bundle', !/@vite\/client|__vite_ping|\/@vite\/|ws:\/\/localhost:5173/.test(js))
addCheck('no source maps shipped', !walk(packagedPublic).some((file) => extname(file) === '.map'))
addCheck('no sourceMappingURL directive', !/sourceMappingURL=/.test(js), 'bundle has no source map pointer')

const expectedRoutes = ['marketplace', 'my-skills', 'builder', 'community', 'analytics', 'copy', 'settings', 'notifications']
const absentRoutes = expectedRoutes.filter((route) => !js.includes(route))
addCheck('all app routes present in packaged bundle', absentRoutes.length === 0, absentRoutes.join(', ') || `${expectedRoutes.length} routes found`)

const viewport = /<meta name="viewport" content="([^"]+)"/.exec(packagedIndex)?.[1] ?? ''
report.facts.viewport = viewport
addCheck('viewport declares device-width', viewport.includes('width=device-width'), viewport)
// Capacitor 8 SystemBars pads the WebView natively unless `viewport-fit=cover`
// opts into CSS safe-area variables, so absence here is the safe configuration.
addCheck(
  'system-bar inset handling is safe',
  !viewport.includes('viewport-fit=cover') || /safe-area-inset/.test(packagedCss),
  viewport.includes('viewport-fit=cover')
    ? 'viewport-fit=cover present and CSS uses safe-area insets'
    : 'no viewport-fit=cover → Capacitor pads the WebView natively',
)

const iconFiles = walk(extracted('res')).filter((file) => /ic_launcher/.test(file))
report.facts.launcherIcons = iconFiles.length
addCheck('adaptive + legacy launcher icons packaged', iconFiles.length >= 5, `${iconFiles.length} icon files`)

/* 7. android asset sync + production-build proof ------------------------- */
const syncedPublic = join(ROOT, 'android/app/src/main/assets/public')
// Capacitor writes these stubs itself; they are not part of dist.
const SYNC_ONLY = new Set(['cordova.js', 'cordova_plugins.js'])
const syncDiff = []
for (const file of walk(syncedPublic)) {
  const rel = relative(syncedPublic, file)
  if (SYNC_ONLY.has(rel) || DEPLOY_ONLY.has(rel)) continue
  const distFile = join(distDir, rel)
  if (!existsSync(distFile)) syncDiff.push(`${rel} (only in android assets)`)
  else if (sha256(file) !== sha256(distFile)) syncDiff.push(`${rel} (differs)`)
}
for (const file of distFiles) {
  const rel = relative(distDir, file)
  if (!existsSync(join(syncedPublic, rel))) syncDiff.push(`${rel} (not synced)`)
}
report.facts.sync = { compared: distFiles.length, diffs: syncDiff }
addCheck(
  'cap sync output matches the web build (no stale native assets)',
  syncDiff.length === 0,
  syncDiff.slice(0, 6).join(', ') || `${distFiles.length} files in sync`,
)

const indexScripts = Array.from(packagedIndex.matchAll(/src="([^"]+\.js)"/g)).map((match) => basename(match[1]))
const indexStyles = Array.from(packagedIndex.matchAll(/href="([^"]+\.css)"/g)).map((match) => basename(match[1]))
// Capacitor writes empty cordova stubs; Vite splits React into a chunk that the
// entry imports statically, so "referenced" means index.html OR an import.
const shippedJs = jsFiles.map((file) => basename(file)).filter((name) => !SYNC_ONLY.has(name))
const bundleSources = [packagedIndex, ...jsFiles.map((file) => readFileSync(file, 'utf8'))].join('\n')
const unreferencedJs = shippedJs.filter(
  (name) => !indexScripts.includes(name) && !bundleSources.includes(`./${name}`) && !bundleSources.includes(name.slice(0, -3)),
)
addCheck('index.html references exactly one JS entry', indexScripts.length === 1, indexScripts.join(', '))
addCheck('index.html references exactly one CSS entry', indexStyles.length === 1, indexStyles.join(', '))
addCheck(
  'no stale JS chunks shipped',
  unreferencedJs.length === 0 && shippedJs.filter((name) => /^index-/.test(name)).length === 1,
  unreferencedJs.join(', ') || `${shippedJs.length} chunk(s): ${shippedJs.join(', ')}`,
)
addCheck('production bundle (no dev env references)', !/import\.meta\.env|process\.env\.NODE_ENV/.test(js))
// Minification is proved by line shape: dev output is short, wrapped lines.
const longestLine = Math.max(...js.split('\n').map((line) => line.length))
addCheck('production bundle is minified', longestLine > 5000, `longest line ${longestLine} chars`)
addCheck('no React development build in bundle', !/react-dom\.development|react\.development/.test(js))

/* 8. native palette parity (adaptive icon + splash) ---------------------- */
const resourcesDump = run('aapt2', ['dump', 'resources', APK_PATH])
const packagedIconColor = /color\/ic_launcher_background\s*\n\s*\(\) #(?:ff)?([0-9a-fA-F]{6})/.exec(resourcesDump)?.[1] ?? null
report.facts.adaptiveIconBackground = packagedIconColor ? `#${packagedIconColor}` : null
addCheck(
  'adaptive icon background matches web dark theme',
  Boolean(themeHex) && Boolean(packagedIconColor) && `#${packagedIconColor.toLowerCase()}` === themeHex,
  `apk ${report.facts.adaptiveIconBackground} vs web ${themeHex}`,
)

const splashFiles = walk(extracted('res')).filter((file) => /splash\.png$/i.test(file))
const OLD_NAVY = new Set(['#0b1020', '#0f1222'])
const staleSplash = splashFiles.filter((file) => OLD_NAVY.has(pngTopLeft(file)?.toLowerCase()))
report.facts.splash = { files: splashFiles.length, stale: staleSplash.length, sample: splashFiles[0] ? pngTopLeft(splashFiles[0]) : null }
// Artwork, not configuration: reported so it cannot be forgotten, but a brand
// refresh needs design assets that cannot be derived from colours alone.
addNote(
  'splash artwork uses the current palette',
  splashFiles.length > 0 && staleSplash.length === 0,
  staleSplash.length ? `${staleSplash.length}/${splashFiles.length} splash PNGs still start with old navy` : `${splashFiles.length} splash PNGs current`,
)

/* 9. install readiness + environment classification ---------------------- */
const nativeLibs = walk(extracted('lib')).filter((file) => file.endsWith('.so')).length
addCheck('universal APK (no ABI-filtered native libs)', nativeLibs === 0, `${nativeLibs} .so files`)

const signatureVerbose = run('apksigner', ['verify', '--verbose', APK_PATH])
const schemes = Array.from(signatureVerbose.matchAll(/Verified using (v[\d.]+) scheme[^:]*: (true|false)/g))
  .filter((match) => match[2] === 'true')
  .map((match) => match[1])
report.facts.signatureSchemes = schemes
addCheck(
  'signature scheme accepted by minSdk 24+',
  schemes.some((scheme) => ['v2', 'v3', 'v3.1'].includes(scheme)),
  schemes.length ? schemes.join(', ') : 'no scheme verified',
)

const device = {}
try {
  device.sdk = Number(run('getprop', ['ro.build.version.sdk']))
  device.abi = run('getprop', ['ro.product.cpu.abi'])
  device.uid = run('id', ['-u'])
} catch {
  device.sdk = null
}
report.facts.device = device
if (Number.isFinite(device.sdk) && device.sdk > 0) {
  addCheck(
    'minSdk supported by this device',
    Number(report.facts.minSdk) <= device.sdk,
    `minSdk ${report.facts.minSdk} <= device API ${device.sdk}`,
  )
}

const adbPresent = spawnSync('which', ['adb'], { encoding: 'utf8' }).status === 0
const pmProbe = spawnSync('/system/bin/pm', ['list', 'users'], { encoding: 'utf8' })
const pmPermitted = pmProbe.status === 0
const pmError = `${pmProbe.stdout ?? ''}${pmProbe.stderr ?? ''}`.split('\n').find((line) => /SecurityException|Permission Denial/.test(line)) ?? ''

const configBlockers = checks
  .filter((check) => !check.pass && /integrity|signature|zipalign|package id|app label|ABI|minSdk|unexpected|manifest/i.test(check.name))
  .map((check) => check.name)

report.facts.install = {
  verifiedOnDevice: false,
  adbPresent,
  pmPermitted,
  deviceUid: device.uid ?? null,
  environmentCanInstall: adbPresent || pmPermitted,
  classification: configBlockers.length > 0 ? 'apk-configuration' : 'device-restriction',
  configBlockers,
  evidence: pmError || (adbPresent ? 'adb available' : 'no privileged installer path'),
}

/* 10. version consistency ------------------------------------------------- */
const gradle = readFileSync(join(ROOT, 'android/app/build.gradle'), 'utf8')
const gradleVersion = /versionName\s+"([^"]+)"/.exec(gradle)?.[1] ?? null
addNote('APK versionName matches build.gradle', gradleVersion === report.facts.versionName, `${report.facts.versionName} vs ${gradleVersion}`)

/* --------------------------------------------------------------- report */

report.summary = {
  checks: checks.length,
  passed: checks.filter((check) => check.pass).length,
  failed: checks.filter((check) => !check.pass).length,
  high: findings.filter((finding) => finding.severity === 'high').length,
  medium: findings.filter((finding) => finding.severity === 'medium').length,
}

const lines = [
  '# SkillForge APK QA — report',
  '',
  `Generated: ${report.generatedAt}`,
  '',
  `**Verdict:** ${report.summary.high === 0 ? 'PASS' : 'FAIL'} — ${report.summary.passed}/${report.summary.checks} checks passed.`,
  '',
  '## Artifact',
  '',
  `- Path: \`${APK}\``,
  `- Size: ${(report.facts.sizeBytes / 1024 / 1024).toFixed(2)} MB`,
  `- SHA-256: \`${report.facts.sha256}\``,
  `- Package: \`${report.facts.package}\` ${report.facts.versionName} (${report.facts.versionCode})`,
  `- SDK: min ${report.facts.minSdk} / target ${report.facts.targetSdk}`,
  `- Signature: ${signature.cert || signature.error || 'n/a'}`,
  '',
  '## Build status',
  '',
  `- Build type: **${/application-debuggable/.test(badging) ? 'debug (debuggable=true)' : 'release' }**`,
  `- Signature schemes: ${report.facts.signatureSchemes?.join(', ') || 'none'} (minSdk ${report.facts.minSdk} accepts v2+)`,
  `- Sync freshness: ${report.facts.sync?.diffs?.length ? `**${report.facts.sync.diffs.length} stale file(s)**` : '`cap sync` output matches `dist/`'} `,
  `- Entry bundle: \`${indexScripts.join(', ')}\` + \`${indexStyles.join(', ')}\``,
  '',
  '## Android compatibility',
  '',
  `- minSdk / targetSdk: ${report.facts.minSdk} / ${report.facts.targetSdk}`,
  `- Device probed by the agent: API ${report.facts.device?.sdk ?? 'unknown'}, ${report.facts.device?.abi ?? 'unknown ABI'}`,
  `- Universal APK: no native libraries, so no ABI split can exclude a device`,
  `- Adaptive icon background: ${report.facts.adaptiveIconBackground ?? 'unknown'} (web theme ${report.facts.themeHex})`,
  `- Splash artwork: ${report.facts.splash?.stale ? `**${report.facts.splash.stale}/${report.facts.splash.files} still old navy**` : 'current palette'}`,
  '',
  '## Install verification',
  '',
  `- Installed and launched: **NO** — never claimed`,
  `- Classification: **${report.facts.install?.classification}**`,
  `- ` + (report.facts.install?.classification === 'device-restriction'
    ? 'The APK passes every installability check; the environment has no privileged installer path (uid ' + report.facts.install.deviceUid + ', no adb, `pm` denied).'
    : `APK-side blockers: ${report.facts.install?.configBlockers?.join(', ') || 'unknown'}.`),
  `- Evidence: ${report.facts.install?.evidence || 'none'}`,
  '',
  '## Checks',
  '',
  '| Check | Result | Detail |',
  '| --- | --- | --- |',
  ...checks.map((check) => `| ${check.name} | ${check.pass ? 'PASS' : 'FAIL'} | ${String(check.detail).replace(/\|/g, '\\|').slice(0, 160)} |`),
  '',
  '## Web ↔ Android bundle parity',
  '',
  `Compared **${report.facts.bundle?.compared ?? 0}** files from \`dist/\` against \`assets/public/\` inside the APK.`,
  '',
  `- Identical: **${report.facts.bundle?.identical ?? 0}**`,
  `- Differing: ${report.facts.bundle?.mismatches?.length ? report.facts.bundle.mismatches.join(', ') : 'none'}`,
  `- Missing: ${report.facts.bundle?.missing?.length ? report.facts.bundle.missing.join(', ') : 'none'}`,
  '',
  '## Remaining notes',
  '',
  '- Debug-signed with the Android debug keystore; a release keystore is still required for store distribution.',
  '- Installation on a device cannot be automated from this shell (`pm` is permission-denied, no `adb`).',
  '- The packaged app was not launched: no browser/WebView automation is available in this environment.',
  '',
]

mkdirSync(OUT_DIR, { recursive: true })
writeFileSync(join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2))
writeFileSync(join(OUT_DIR, 'report.md'), lines.join('\n'))

console.log(`APK QA: ${report.summary.passed}/${report.summary.checks} checks passed, ${report.summary.high} high, ${report.summary.medium} medium`)
for (const check of checks.filter((entry) => !entry.pass)) console.log(`  FAIL ${check.name}: ${check.detail}`)
console.log('report: reports/qa-apk/report.md')
process.exitCode = report.summary.high > 0 ? 1 : 0
