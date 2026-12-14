import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { APP_DATA_KEY } from '@/store/appData'
import { renderApp } from './test-utils'

/**
 * QA Agent — primary interaction flows across page boundaries.
 *
 * Feature tests cover each page in isolation. These flows drive the real
 * router: navigation transitions, drawer close-on-navigate, state that must
 * survive a route change, and the not-found recovery path.
 */

const baseMatchMedia = window.matchMedia

function setMobile() {
  window.matchMedia = ((query: string) => ({
    matches:
      query.includes('prefers-reduced-motion') ||
      query.includes('prefers-color-scheme: dark') ||
      /\(max-width:\s*(639|767|1023)px\)/.test(query),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

afterEach(() => {
  window.matchMedia = baseMatchMedia
})

describe('QA agent — navigation flows', () => {
  it('sidebar link navigates to the target page and moves aria-current', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp('/')

    await screen.findByRole('heading', { level: 1, name: /welcome back/i })
    const sidebar = document.querySelector('aside')
    expect(sidebar).toBeTruthy()

    await user.click(within(sidebar as HTMLElement).getByRole('link', { name: 'AI Marketplace' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: /discover your next skill/i }),
    ).toBeInTheDocument()
    await waitFor(() => {
      const current = within(sidebar as HTMLElement).getByRole('link', { name: 'AI Marketplace' })
      expect(current).toHaveAttribute('aria-current', 'page')
    })
  })

  it('mobile drawer closes after navigating and leaves no dialog behind', async () => {
    const user = userEvent.setup({ delay: null })
    setMobile()
    renderApp('/')

    await user.click(screen.getByRole('button', { name: /open navigation menu/i }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('link', { name: 'Skill Builder' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(
      await screen.findByRole('heading', { level: 1, name: /build skills in the browser/i }),
    ).toBeInTheDocument()
  })

  it('not-found page offers a working way back home', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp('/this-route-does-not-exist')

    await screen.findByRole('heading', { level: 1, name: /went missing/i })
    await user.click(screen.getByRole('link', { name: /back to home/i }))

    expect(
      await screen.findByRole('heading', { level: 1, name: /welcome back/i }),
    ).toBeInTheDocument()
  })
})

describe('QA agent — state flows', () => {
  it('vault favourite survives a route change and a remount', async () => {
    const user = userEvent.setup({ delay: null })
    const first = renderApp('/marketplace')

    const card = (await screen.findAllByTestId('skill-card'))[0]
    const favourite = within(card).getAllByRole('button').find((button) =>
      /add .* to your vault/i.test(button.getAttribute('aria-label') ?? ''),
    )
    expect(favourite, 'no vault button on the first marketplace card').toBeTruthy()

    const name = favourite?.getAttribute('aria-label') ?? ''
    await user.click(favourite as HTMLElement)
    await waitFor(() =>
      expect(within(card).getAllByRole('button').some((button) =>
        /remove .* from your vault/i.test(button.getAttribute('aria-label') ?? ''),
      )).toBe(true),
    )

    first.unmount()
    renderApp('/marketplace')
    const again = (await screen.findAllByTestId('skill-card'))[0]
    expect(
      within(again).getAllByRole('button').some((button) =>
        /remove .* from your vault/i.test(button.getAttribute('aria-label') ?? ''),
      ),
      `vault state for "${name}" did not persist`,
    ).toBe(true)
  })

  it('builder save lands in My Skills after a route change', async () => {
    const user = userEvent.setup({ delay: null })
    const first = renderApp('/builder')

    await screen.findByRole('heading', { level: 1, name: /build skills in the browser/i })
    const editor = screen.getByLabelText('SKILL.md content')
    fireEvent.change(editor, {
      target: { value: '# QA Agent Skill\n\nCreated by the autonomous QA run.' },
    })

    await user.click(screen.getByRole('tab', { name: 'Details' }))
    const nameField = screen.getByLabelText('Name (English)')
    await user.clear(nameField)
    await user.type(nameField, 'QA Agent Skill')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText(/saved to your local library/i)
    await waitFor(() => {
      const raw = window.localStorage.getItem(APP_DATA_KEY)
      const skills = raw ? JSON.parse(raw).localSkills : []
      expect(skills).toHaveLength(1)
    })

    first.unmount()
    renderApp('/my-skills')
    await screen.findByRole('heading', { level: 1, name: /your skills, in one place/i })
    expect(await screen.findByRole('button', { name: 'QA Agent Skill' })).toBeInTheDocument()
  })
})
