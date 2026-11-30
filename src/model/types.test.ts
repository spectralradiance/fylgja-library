import { describe, expect, it } from 'vitest'
import { MEDIA_TYPES, STATUSES } from './types.ts'

describe('data model', () => {
  it('covers the first three media types and statuses', () => {
    expect(MEDIA_TYPES).toEqual(['book', 'album', 'movie'])
    expect(STATUSES).toEqual(['todo', 'in-progress', 'done'])
  })
})
