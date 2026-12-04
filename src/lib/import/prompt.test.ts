import { describe, expect, it } from 'vitest'

import { fixUpPrompt, importPrompt } from './prompt'

describe('importPrompt', () => {
  const prompt = importPrompt()

  it('carries the shape the answer must follow', () => {
    expect(prompt).toContain('"days"')
    expect(prompt).toContain('"legs"')
    expect(prompt).toContain('"stays"')
  })

  it('asks for one JSON object and nothing else', () => {
    expect(prompt).toMatch(/only one JSON object/i)
  })

  it('keeps identity documents and booking numbers out', () => {
    expect(prompt).toMatch(/passport/i)
    expect(prompt).toMatch(/booking (reference|number)/i)
  })
})

describe('fixUpPrompt', () => {
  it('lists what was wrong and asks for the whole object again', () => {
    const text = fixUpPrompt(['Day 2: date — Use YYYY-MM-DD'])
    expect(text).toContain('- Day 2: date — Use YYYY-MM-DD')
    expect(text).toMatch(/whole JSON object again/i)
  })
})

describe('the schema in the prompt', () => {
  it('explains the fields an AI could guess wrong', () => {
    const prompt = importPrompt()
    expect(prompt).toMatch(/ISO 4217/)
    expect(prompt).toMatch(/ISO 3166/)
  })
})
