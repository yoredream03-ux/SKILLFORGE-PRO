import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from './test-utils'

/**
 * QA Agent — DOM crawl.
 *
 * Mounts the real route table for every discovered URL under three media
 * profiles, then asserts cross-cutting invariants that no single feature test
 * owns: one main landmark, one h1, no duplicate ids, no nested interactive
 * elements, accessible names on every control, labelled inputs, alt text,
 * no render errors and no broken internal links.
 *
 * It cannot test pixels: jsdom has no layout engine and this Termux image has
 * no browser binary. Responsive behaviour is asserted as DOM contract
 * (drawer open/close, `lg:*` visibility classes) plus the static scan in
 * scripts/qa-agent.mjs.
 */

interface Finding {
  type: string
  severity: 'high' | 'medium' | 'low'
  detail: string
}

interface RouteRecord {
  url: string
  profile: string
  width: number
  title: string
  h1: string[]
  counts: Record<string, number>
  findings: Finding[]
  consoleErrors: string[]
  consoleWarnings: string[]
}

const ROUTES: Array<{ url: string; label: string }> = [
  { url: '/', label: 'overview' },
  { url: '/marketplace', label: 'marketplace' },
  { url: '/my-skills', label: 'my-skills' },
  { url: '/builder', label: 'builder' },
  { url: '/community', label: 'community' },
  { url: '/community/layla', label: 'community-demo-profile' },
  { url: '/community/ghost', label: 'community-current-profile' },
  { url: '/community/this-profile-does-not-exist', label: 'community-missing-profile' },
  { url: '/analytics', label: 'analytics' },
  { url: '/copy', label: 'copy' },
  { url: '/settings', label: 'settings' },
  { url: '/profile', label: 'profile' },
  { url: '/notifications', label: 'notifications' },
  { url: '/help', label: 'help' },
  { url: '/dashboard', label: 'redirect-dashboard' },
  { url: '/this-route-does-not-exist', label: 'not-found' },
]

const PROFILES = [
  { name: 'mobile', width: 390 },
  { name: 'tablet', width: 768 },
  { name: 'desktop', width: 1440 },
] as const

/** Route patterns the router can actually resolve. */
const KNOWN_ROUTES = [
  '/',
  '/marketplace',
  '/my-skills',
  '/builder',
  '/community',
  '/analytics',
  '/copy',
  '/settings',
  '/profile',
  '/notifications',
  '/help',
]

const baseMatchMedia = window.matchMedia

function setMedia(width: number) {
  window.matchMedia = ((query: string) => {
    let matches = false
    const min = query.match(/\(min-width:\s*(\d+)px\)/)
    const max = query.match(/\(max-width:\s*(\d+)px\)/)
    if (min) matches = width >= Number(min[1])
    else if (max) matches = width <= Number(max[1])
    else if (query.includes('prefers-reduced-motion')) matches = true
    else if (query.includes('prefers-color-scheme: dark')) matches = true
    else if (query.includes('pointer: coarse')) matches = width < 1024

    return {
      matches,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList
  }) as typeof window.matchMedia
}

function accessibleName(el: Element): string {
  const aria = el.getAttribute('aria-label')?.trim()
  if (aria) return aria
  const labelledBy = el.getAttribute('aria-labelledby')
  if (labelledBy) {
    const text = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (text) return text
  }
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
  if (text) return text
  return el.getAttribute('title')?.trim() ?? ''
}

function hasLabel(el: Element): boolean {
  if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return true
  if (el.closest('label')) return true
  const id = el.getAttribute('id')
  if (!id) return false
  return Array.from(document.querySelectorAll('label[for]')).some(
    (label) => label.getAttribute('for') === id,
  )
}

function isKnownPath(path: string): boolean {
  if (KNOWN_ROUTES.includes(path)) return true
  return /^\/community\/[^/]+$/.test(path)
}

const records: RouteRecord[] = []
const collectedLinks = new Map<string, string[]>()

function analyse(url: string, profile: string, width: number): RouteRecord {
  const findings: Finding[] = []
  const add = (type: string, severity: Finding['severity'], detail: string) =>
    findings.push({ type, severity, detail })

  const mains = document.querySelectorAll('main')
  if (mains.length !== 1) add('landmark-main', 'high', `expected 1 <main>, found ${mains.length}`)

  const h1s = Array.from(document.querySelectorAll('h1'))
  if (h1s.length === 0) add('heading-h1', 'medium', 'page has no <h1>')
  if (h1s.length > 1)
    add('heading-h1', 'medium', `page has ${h1s.length} <h1> elements: ${h1s.map((h) => h.textContent?.trim()).join(' | ')}`)

  const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id)
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index)
  if (duplicates.length > 0)
    add('duplicate-id', 'high', `duplicate ids: ${[...new Set(duplicates)].join(', ')}`)

  const nested = document.querySelectorAll(
    'a[href] a[href], a[href] button, button a[href], button input, button select, button textarea, a[href] input:not([type="hidden"]), a[href] select, a[href] textarea',
  )
  nested.forEach((el) => {
    add(
      'nested-interactive',
      'high',
      `<${el.tagName.toLowerCase()}> nested inside an interactive ancestor: "${accessibleName(el).slice(0, 60)}"`,
    )
  })

  const hiddenFocusable = document.querySelectorAll(
    '[aria-hidden="true"] a[href], [aria-hidden="true"] button, [aria-hidden="true"] input:not([type="hidden"]), [aria-hidden="true"] select, [aria-hidden="true"] textarea',
  )
  hiddenFocusable.forEach((el) => {
    add(
      'aria-hidden-focusable',
      'high',
      `<${el.tagName.toLowerCase()}> is focusable but inside aria-hidden="true"`,
    )
  })

  const buttons = Array.from(document.querySelectorAll('button'))
  buttons.forEach((el) => {
    if (!accessibleName(el)) add('button-name', 'high', `<button> with no accessible name (class="${(el.className || '').slice(0, 60)}")`)
  })

  const controls = Array.from(
    document.querySelectorAll('input:not([type="hidden"]), select, textarea'),
  )
  controls.forEach((el) => {
    if (!hasLabel(el))
      add(
        'control-label',
        'high',
        `<${el.tagName.toLowerCase()}${el.getAttribute('type') ? ` type=${el.getAttribute('type')}` : ''}> has no associated label or aria-label`,
      )
  })

  const images = Array.from(document.querySelectorAll('img'))
  images.forEach((el) => {
    if (!el.hasAttribute('alt')) add('image-alt', 'high', `<img src="${el.getAttribute('src') ?? ''}"> has no alt attribute`)
  })

  const links = Array.from(document.querySelectorAll('a[href]'))
  links.forEach((el) => {
    const href = el.getAttribute('href') ?? ''
    if (!href || href === '#') add('link-href', 'high', 'link has empty or "#" href')
    if (!accessibleName(el)) add('link-name', 'medium', `link to "${href}" has no accessible text`)
    if (el.getAttribute('target') === '_blank' && !/noopener/.test(el.getAttribute('rel') ?? ''))
      add('link-target-blank', 'high', `target=_blank without rel=noopener: ${href}`)

    if (!href.startsWith('/') || href.startsWith('//')) return
    const path = href.split('#')[0].split('?')[0]
    if (!path) return
    const sources = collectedLinks.get(path) ?? []
    if (!sources.includes(url)) sources.push(url)
    collectedLinks.set(path, sources)
    if (!isKnownPath(path)) add('broken-link', 'high', `internal link "${href}" does not match any route`)
  })

  const current = document.querySelectorAll('[aria-current="page"]')
  if (current.length > 1)
    add('aria-current', 'medium', `${current.length} elements marked aria-current="page"`)

  // Tabs must point at a real panel, and each tablist exactly one selected tab.
  document.querySelectorAll('[role="tablist"]').forEach((list) => {
    const selected = list.querySelectorAll('[role="tab"][aria-selected="true"]')
    if (selected.length !== 1)
      add('tab-selection', 'high', `tablist has ${selected.length} selected tabs`)
  })
  const selectedTab = document.querySelector('[role="tab"][aria-selected="true"]')
  const panel = document.querySelector('[role="tabpanel"]')
  if (selectedTab && panel) {
    const controls = selectedTab.getAttribute('aria-controls')
    if (!controls || !document.getElementById(controls))
      add('tab-panel', 'high', `selected tab aria-controls="${controls ?? ''}" does not resolve`)
    const labelledBy = panel.getAttribute('aria-labelledby')
    if (!labelledBy || !document.getElementById(labelledBy))
      add('tab-panel', 'high', `tabpanel aria-labelledby="${labelledBy ?? ''}" does not resolve`)
  } else if (selectedTab && !panel) {
    add('tab-panel', 'high', 'selected tab has no tabpanel')
  }

  return {
    url,
    profile,
    width,
    title: document.title,
    h1: h1s.map((h) => (h.textContent ?? '').replace(/\s+/g, ' ').trim()),
    counts: {
      links: links.length,
      buttons: buttons.length,
      controls: controls.length,
      images: images.length,
      headings: document.querySelectorAll('h1, h2, h3').length,
    },
    findings,
    consoleErrors: [],
    consoleWarnings: [],
  }
}

afterEach(() => {
  window.matchMedia = baseMatchMedia
})

afterAll(() => {
  const payload = {
    generatedAt: new Date().toISOString(),
    profiles: PROFILES,
    routes: records,
    links: Array.from(collectedLinks.entries()).map(([href, sources]) => ({ href, sources })),
  }
  // The orchestrator parses this single line. Console is used instead of fs so
  // the test keeps the browser-flavoured test tsconfig.
  // eslint-disable-next-line no-console
  console.log(
    'QA_AGENT_EVIDENCE ' +
      JSON.stringify(payload, (_key, value) => {
        if (value instanceof Error) {
          return value.stack ?? value.message
        }

        return value
      }),
  )
})

describe('QA agent — every route at every media profile', () => {
  for (const route of ROUTES) {
    it(`${route.label} (${route.url})`, async () => {
      for (const profile of PROFILES) {
        setMedia(profile.width)

        const errors: string[] = []
        const warnings: string[] = []
        const errorSpy = vi.spyOn(console, 'error').mockImplementation((...args) => {
          errors.push(args.map((a) => (a instanceof Error ? a.stack ?? a.message : String(a))).join(' '))
        })
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation((...args) => {
          warnings.push(args.map(String).join(' '))
        })

        try {
          const view = renderApp(route.url)
          await waitFor(() => expect(document.body.textContent ?? '').not.toHaveLength(0))

          const record = analyse(route.url, profile.name, profile.width)
          view.unmount()
          record.consoleErrors = errors
          record.consoleWarnings = warnings.filter((w) => /Warning:|validateDOMNesting|Invalid|Each child/i.test(w))

          errors.forEach((message) =>
            record.findings.push({
              type: 'console-error',
              severity: 'high',
              detail: message.split('\n').slice(0, 4).join(' ').slice(0, 300),
            }),
          )
          record.consoleWarnings.forEach((message) =>
            record.findings.push({ type: 'react-warning', severity: 'medium', detail: message.slice(0, 300) }),
          )

          if (document.body.textContent?.includes('Something went wrong') || document.querySelector('#error-fallback')) {
            record.findings.push({ type: 'render-crash', severity: 'high', detail: 'error fallback rendered' })
          }

          records.push(record)

          const high = record.findings.filter((f) => f.severity === 'high')
          expect(
            high,
            `${route.url} @ ${profile.name}\n${high.map((f) => `  [${f.type}] ${f.detail}`).join('\n')}`,
          ).toHaveLength(0)
        } finally {
          errorSpy.mockRestore()
          warnSpy.mockRestore()
        }
      }
    })
  }
})

describe('QA agent — link integrity', () => {
  it('every internal link resolves to a declared route', () => {
    const broken = Array.from(collectedLinks.keys()).filter((href) => !isKnownPath(href))
    expect(broken, `unresolvable internal links: ${broken.join(', ')}`).toHaveLength(0)
  })
})

describe('QA agent — shell interaction per viewport', () => {
  it('mobile drawer opens, locks scroll, traps role, and closes on Escape', async () => {
    const user = userEvent.setup()
    setMedia(390)
    renderApp('/')

    const trigger = screen.getByRole('button', { name: /open navigation menu/i })
    expect(trigger.className).toContain('lg:hidden')

    await user.click(trigger)
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(document.body.style.overflow).toBe('hidden')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.body.style.overflow).toBe('')
  })

  it('mobile drawer closes via its backdrop button', async () => {
    const user = userEvent.setup()
    setMedia(390)
    renderApp('/')
    await user.click(screen.getByRole('button', { name: /open navigation menu/i }))
    await screen.findByRole('dialog')
    await user.click(screen.getAllByRole('button', { name: /close navigation menu/i })[0])
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('desktop sidebar is DOM-declared visible at lg and hidden below it', async () => {
    setMedia(1440)
    renderApp('/')
    const sidebars = Array.from(document.querySelectorAll('aside'))
    const permanent = sidebars.find((el) => el.className.includes('lg:flex'))
    expect(permanent, 'no sidebar with lg:flex class').toBeTruthy()
    expect(permanent?.className).toContain('hidden')
    expect(screen.getByRole('button', { name: /open navigation menu/i }).className).toContain('lg:hidden')
  })

  it('theme toggle switches the document theme', async () => {
    const user = userEvent.setup()
    setMedia(1440)
    renderApp('/')
    const root = document.documentElement
    const before = root.classList.contains('dark')
    await user.click(screen.getByRole('button', { name: /theme/i }))
    await waitFor(() => expect(root.classList.contains('dark')).toBe(!before))
  })

  it('language toggle switches the document direction to RTL and back', async () => {
    const user = userEvent.setup()
    setMedia(1440)
    renderApp('/')
    const toggle = () => screen.getByRole('button', { name: /switch to|التبديل/i })
    await user.click(toggle())
    await waitFor(() => expect(document.documentElement.dir).toBe('rtl'))
    await user.click(toggle())
    await waitFor(() => expect(document.documentElement.dir).toBe('ltr'))
  })

  it('active navigation link is marked aria-current on every top-level route', () => {
    for (const href of KNOWN_ROUTES) {
      const { unmount } = renderApp(href)
      const current = Array.from(document.querySelectorAll('[aria-current="page"]'))
      expect(
        current.length,
        `expected exactly one aria-current link on ${href}, found ${current.length}`,
      ).toBe(1)
      unmount()
    }
  })
})

describe('QA agent — forms', () => {
  it('marketplace search filters the catalog and clears', async () => {
    const user = userEvent.setup()
    setMedia(1440)
    renderApp('/marketplace')

    const before = screen.queryAllByTestId('skill-card').length
    expect(before).toBeGreaterThan(0)

    const box = screen.getByRole('searchbox')
    await user.type(box, 'zzzz-no-such-skill')
    await waitFor(() =>
      expect(screen.queryAllByTestId('skill-card').length).toBeLessThan(before),
    )

    await user.clear(box)
    await waitFor(() => expect(screen.queryAllByTestId('skill-card').length).toBe(before))
  })

  it('marketplace category chip is a pressed toggle', async () => {
    setMedia(1440)
    renderApp('/marketplace')
    const chip = screen.getByRole('button', { name: /^all categories$/i })
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(chip)
    expect(document.querySelectorAll('button[aria-pressed="true"]').length).toBeGreaterThan(0)
  })
})
