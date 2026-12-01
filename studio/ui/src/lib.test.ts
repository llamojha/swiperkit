import { describe, expect, it } from 'vitest'
import { descriptionOk, stateWords } from './lib'

describe('descriptionOk', () => {
  it('checks the length bounds and one-line rule', () => {
    expect(descriptionOk('')).toBe(false)
    expect(descriptionOk('x')).toBe(true)
    expect(descriptionOk('x'.repeat(200))).toBe(true)
    expect(descriptionOk('x'.repeat(201))).toBe(false)
    expect(descriptionOk('a\nb')).toBe(false)
  })
})

describe('stateWords', () => {
  it('names every exit state and the failure case', () => {
    expect(stateWords('generated', false)).toMatch(/Generated/)
    expect(stateWords('needs-input', false)).toMatch(/Needs input/)
    expect(stateWords('core-gap', false)).toMatch(/Core gap/)
    expect(stateWords(null, true)).toMatch(/Failed/)
  })
})
