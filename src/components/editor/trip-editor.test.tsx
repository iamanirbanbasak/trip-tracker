// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { threeZoneTrip } from '../../../test/trips'
import type { Trip } from '@/lib/trip/schema'

import { TripEditor, type SubmitResult } from './trip-editor'

afterEach(cleanup)

const renderEditor = (onSubmit = vi.fn(async (): Promise<SubmitResult> => ({ ok: true }))) => {
  render(<TripEditor initial={threeZoneTrip} submitLabel="Save trip" onSubmit={onSubmit} />)
  return onSubmit
}

const typeInto = (label: string, value: string, scope: HTMLElement = document.body) =>
  fireEvent.change(within(scope).getAllByLabelText(label)[0], { target: { value } })

describe('TripEditor', () => {
  it('submits the edited trip', async () => {
    const onSubmit = renderEditor()
    typeInto('Trip name', 'Spring hop, take two')
    fireEvent.click(screen.getByRole('button', { name: 'Save trip' }))
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect((onSubmit.mock.calls[0] as unknown as [Trip])[0].name).toBe('Spring hop, take two')
  })

  it('lists problems and blocks saving until they are fixed', () => {
    renderEditor()
    const travellers = screen.getByRole('region', { name: 'Travellers' })
    typeInto('Name', '', travellers)
    expect(screen.getByRole('button', { name: 'Save trip' })).toHaveProperty('disabled', true)
    expect(screen.getByText('Problems (1)')).toBeTruthy()
    expect(screen.getByText(/Traveller 1: name/)).toBeTruthy()
  })

  it('adds the next day', () => {
    renderEditor()
    const days = screen.getByRole('region', { name: 'Days and plan' })
    const before = within(days).getAllByLabelText('Date').length
    fireEvent.click(within(days).getByRole('button', { name: 'Add a day' }))
    const dates = within(days).getAllByLabelText('Date') as HTMLInputElement[]
    expect(dates).toHaveLength(before + 1)
    expect(dates[dates.length - 1].value).toBe('2026-04-01')
  })

  it('keeps the draft and offers a reload when someone else saved first', async () => {
    renderEditor(
      vi.fn(async (): Promise<SubmitResult> => ({ ok: false, message: 'x', stale: true })),
    )
    typeInto('Trip name', 'Mine')
    fireEvent.click(screen.getByRole('button', { name: 'Save trip' }))
    expect(await screen.findByText('Someone else changed this trip')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
    expect((screen.getAllByLabelText('Trip name')[0] as HTMLInputElement).value).toBe('Mine')
  })

  it('shows a refusal from the server in plain words', async () => {
    const message = 'Expenses still use wallet "card". Rename it instead of removing it.'
    renderEditor(vi.fn(async (): Promise<SubmitResult> => ({ ok: false, message })))
    fireEvent.click(screen.getByRole('button', { name: 'Save trip' }))
    expect(await screen.findByText(message)).toBeTruthy()
  })

  it('accepts decimal amounts as they are typed', async () => {
    const onSubmit = renderEditor()
    const currencies = screen.getByRole('region', { name: 'Currencies' })
    const rate = within(currencies).getAllByLabelText('GBP per 1')[1] as HTMLInputElement
    for (const typed of ['0', '0.', '0.9', '0.93']) {
      fireEvent.change(rate, { target: { value: typed } })
      expect(rate.value).toBe(typed)
    }
    fireEvent.click(screen.getByRole('button', { name: 'Save trip' }))
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const trip = (onSubmit.mock.calls[0] as unknown as [Trip])[0]
    expect(trip.currencies.find((c) => c.code === 'EUR')?.rateToHome).toBe(0.93)
  })

  it('adds a journey even when the home time zone is half typed', () => {
    renderEditor()
    typeInto('Home time zone', 'Europe/Lon')
    const journeys = screen.getByRole('region', { name: 'Journeys' })
    fireEvent.click(within(journeys).getByRole('button', { name: 'Add a journey' }))
    expect(within(journeys).getAllByLabelText('Name').length).toBe(threeZoneTrip.legs.length + 1)
  })

  it('lets a journey time zone be typed letter by letter', () => {
    renderEditor()
    const journeys = screen.getByRole('region', { name: 'Journeys' })
    const zone = within(journeys).getAllByLabelText('Arrives: time zone')[0] as HTMLInputElement
    fireEvent.change(zone, { target: { value: 'Asia/To' } })
    expect(zone.value).toBe('Asia/To')
    fireEvent.change(zone, { target: { value: 'Asia/Tokyo' } })
    expect(zone.value).toBe('Asia/Tokyo')
  })

  it('keeps the same currency code box while typing', () => {
    renderEditor()
    const currencies = screen.getByRole('region', { name: 'Currencies' })
    const code = within(currencies).getAllByLabelText('Code')[2]
    fireEvent.change(code, { target: { value: 'A' } })
    expect(within(currencies).getAllByLabelText('Code')[2]).toBe(code)
  })

  it('keeps a plan item in place while its time changes, and sorts on save', async () => {
    const onSubmit = renderEditor()
    const days = screen.getByRole('region', { name: 'Days and plan' })
    const times = within(days).getAllByLabelText('Time') as HTMLInputElement[]
    fireEvent.change(times[0], { target: { value: '23:00' } })
    expect((within(days).getAllByLabelText('Time')[0] as HTMLInputElement).value).toBe('23:00')
    fireEvent.click(screen.getByRole('button', { name: 'Save trip' }))
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const trip = (onSubmit.mock.calls[0] as unknown as [Trip])[0]
    expect(trip.days[0].items.map((i) => i.at)).toEqual([1140, 1380])
  })

  it('re-expresses every rate when the home currency changes', async () => {
    const onSubmit = renderEditor()
    fireEvent.change(screen.getAllByLabelText('Home currency')[0], { target: { value: 'EUR' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save trip' }))
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const rates = Object.fromEntries(
      (onSubmit.mock.calls[0] as unknown as [Trip])[0].currencies.map((c) => [
        c.code,
        c.rateToHome,
      ]),
    )
    expect(rates.EUR).toBe(1)
    expect(rates.GBP).toBeCloseTo(1 / 0.86)
    expect(rates.AED).toBeCloseTo(0.21 / 0.86)
  })

  it('stays disabled after a successful save, so a second tap does nothing', async () => {
    const onSubmit = renderEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Save trip' }))
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    await new Promise((resolve) => setTimeout(resolve, 20))
    fireEvent.click(screen.getByRole('button', { name: /Sav/ }))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})
