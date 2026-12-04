// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => nav }))

import { readFileSync } from 'node:fs'
import path from 'node:path'

import { NewTrip } from './new-trip'

const goa = readFileSync(
  path.resolve(import.meta.dirname, '../../../test/fixtures/goa-draft.json'),
  'utf8',
)

const field = (label: string) => screen.getAllByLabelText(label)[0]

beforeEach(() => {
  nav.push.mockClear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ trip: { id: 'abc' } }, { status: 201 })),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('NewTrip', () => {
  it('starts a trip from a few answers and opens it', async () => {
    render(<NewTrip userName="Asha Rao" />)
    fireEvent.click(screen.getByRole('button', { name: 'Start blank' }))
    fireEvent.change(field('Trip name'), { target: { value: 'Goa with friends' } })
    fireEvent.change(field('Your name'), { target: { value: 'Asha Rao' } })
    fireEvent.change(field('Home currency'), { target: { value: 'INR' } })
    fireEvent.change(field('First day'), { target: { value: '2027-01-10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    fireEvent.click(await screen.findByRole('button', { name: 'Create trip' }))
    await vi.waitFor(() => expect(nav.push).toHaveBeenCalledWith('/t/abc'))

    const [url, init] = vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/trips')
    const body = JSON.parse(String(init.body)) as { trip: { name: string }; personId: string }
    expect(body.trip.name).toBe('Goa with friends')
    expect(body.personId).toBe('asha-rao')
  })

  it('asks for the basics, with a real time zone, before continuing', () => {
    render(<NewTrip userName="Asha Rao" />)
    fireEvent.click(screen.getByRole('button', { name: 'Start blank' }))
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveProperty('disabled', true)
    fireEvent.change(field('Trip name'), { target: { value: 'Goa' } })
    fireEvent.change(field('Home time zone'), { target: { value: 'Asia/Kolk' } })
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveProperty('disabled', true)
  })

  it('shows why the server refused', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ error: 'Sign in first.' }, { status: 401 })),
    )
    render(<NewTrip userName="Asha Rao" />)
    fireEvent.click(screen.getByRole('button', { name: 'Start blank' }))
    fireEvent.change(field('Trip name'), { target: { value: 'Goa' } })
    fireEvent.change(field('Your name'), { target: { value: 'Asha' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Create trip' }))
    expect(await screen.findByText('Sign in first.')).toBeTruthy()
    expect(nav.push).not.toHaveBeenCalled()
  })

  it('fills the trip from an AI answer and lists what to check', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<NewTrip userName="Dev" />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy the prompt' }))
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled())

    fireEvent.change(screen.getByLabelText("The AI's answer"), { target: { value: goa } })
    fireEvent.click(screen.getByRole('button', { name: 'Read it' }))

    expect(((await screen.findAllByLabelText('Trip name'))[0] as HTMLInputElement).value).toBe(
      'Goa long weekend',
    )
    expect(screen.getByText(/Basilica of Bom Jesus \(from "morning: churches"\)/)).toBeTruthy()
    expect((screen.getByLabelText('You are') as HTMLSelectElement).value).toBe('dev')

    fireEvent.click(screen.getByRole('button', { name: 'Create trip' }))
    await vi.waitFor(() => expect(nav.push).toHaveBeenCalledWith('/t/abc'))
    const [, init] = vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit]
    expect((JSON.parse(String(init.body)) as { personId: string }).personId).toBe('dev')
  })

  it('explains a bad answer and offers a fix-up prompt', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<NewTrip userName="Dev" />)
    fireEvent.change(screen.getByLabelText("The AI's answer"), {
      target: { value: 'Sorry, I cannot read that file.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Read it' }))
    expect(await screen.findByText(/doesn't look like the trip data/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Copy a fix-up prompt' }))
    await vi.waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/whole JSON object again/)),
    )
  })

  it('shows the prompt to copy by hand when the clipboard is blocked', async () => {
    const writeText = vi.fn(async () => Promise.reject(new Error('denied')))
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<NewTrip userName="Dev" />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy the prompt' }))
    const shown = (await screen.findByLabelText('The prompt')) as HTMLTextAreaElement
    expect(shown.value).toMatch(/only one JSON object/)
  })

  it('does not guess who you are from a partial name', async () => {
    render(<NewTrip userName="A" />)
    fireEvent.change(screen.getByLabelText("The AI's answer"), { target: { value: goa } })
    fireEvent.click(screen.getByRole('button', { name: 'Read it' }))
    expect(((await screen.findByLabelText('You are')) as HTMLSelectElement).value).toBe('')
  })
})
