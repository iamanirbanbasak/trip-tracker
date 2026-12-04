// @vitest-environment node
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useExpenses } from './use-expenses'

function Probe() {
  const { expenses } = useExpenses('trip-1', 'user-1')
  return <p>{expenses.length}</p>
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useExpenses on the server', () => {
  it('renders without warning that the phone has no storage', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(renderToString(<Probe />)).toContain('0')
    expect(warn).not.toHaveBeenCalled()
  })
})
