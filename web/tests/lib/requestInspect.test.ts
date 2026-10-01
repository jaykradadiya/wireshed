import { describe, expect, it } from 'vitest'
import { contentTypeLabel, queryParamEntries } from '@/lib/requestInspect'

describe('requestInspect', () => {
  it('labels content type', () => {
    expect(contentTypeLabel('application/json')).toBe('application/json')
    expect(contentTypeLabel('')).toBe('—')
    expect(contentTypeLabel(undefined)).toBe('—')
  })

  it('normalizes query params from object or json string', () => {
    expect(queryParamEntries({ a: '1', b: '2' })).toEqual({ a: '1', b: '2' })
    expect(queryParamEntries('{"x":"y"}')).toEqual({ x: 'y' })
    expect(queryParamEntries('not-json')).toEqual({})
  })
})
