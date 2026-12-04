// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import PrivacyPage from './page'

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('privacy page', () => {
  it('names the contact email from CONTACT_EMAIL as a mail link', () => {
    vi.stubEnv('CONTACT_EMAIL', 'owner@example.com')
    render(<PrivacyPage />)
    const links = screen.getAllByRole('link', { name: 'owner@example.com' })
    expect(links[0].getAttribute('href')).toBe('mailto:owner@example.com')
  })

  it('still reads sensibly when no contact email is set', () => {
    vi.stubEnv('CONTACT_EMAIL', '')
    render(<PrivacyPage />)
    expect(screen.queryByRole('link', { name: /@/ })).toBeNull()
    expect(screen.getAllByText(/the person who runs this site/).length).toBeGreaterThan(0)
  })

  it('says what is stored and that it is never sold', () => {
    vi.stubEnv('CONTACT_EMAIL', '')
    render(<PrivacyPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy' })).toBeTruthy()
    expect(screen.getByText(/never sold/i)).toBeTruthy()
  })
})
