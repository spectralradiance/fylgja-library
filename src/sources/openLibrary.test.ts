import { describe, expect, it, vi } from 'vitest'
import { openLibrary, toDetails, type OpenLibraryDoc } from './openLibrary.ts'

const doc: OpenLibraryDoc = {
  key: '/works/OL893414W',
  title: 'Dune',
  author_name: ['Frank Herbert'],
  author_key: ['OL79034A'],
  first_publish_year: 1965,
  cover_i: 11481354,
  subject: ['Science fiction', 'nyt:mass-market-monthly=2021-11-07', 'Ecology', 'Science fiction'],
}

function mockFetch(docs: OpenLibraryDoc[]) {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => Response.json({ numFound: docs.length, docs }))
}

describe('Open Library', () => {
  it('maps a work into the shared shape', () => {
    expect(toDetails(doc)).toEqual({
      sourceId: 'OL893414W',
      type: 'book',
      title: 'Dune',
      year: 1965,
      coverUrl: 'https://covers.openlibrary.org/b/id/11481354-M.jpg',
      byline: 'Frank Herbert',
      externalIds: { openLibrary: 'OL893414W' },
      credits: [
        { name: 'Frank Herbert', role: 'author', externalIds: { openLibrary: 'OL79034A' } },
      ],
      subjects: ['Science fiction', 'Ecology'],
    })
  })

  it('leaves out covers and authors the source lacks', () => {
    const bare = toDetails({ key: '/works/OL1W', title: 'Anonymous', cover_i: -1 })
    expect(bare.coverUrl).toBeUndefined()
    expect(bare.credits).toEqual([])
  })

  it('searches works only', async () => {
    const fetch = mockFetch([doc, { key: '/authors/OL79034A', title: 'not a work' }])
    const results = await openLibrary.search('dune')
    expect(results.map((r) => r.sourceId)).toEqual(['OL893414W'])
    const url = new URL(String(fetch.mock.calls[0]?.[0]))
    expect(url.origin + url.pathname).toBe('https://openlibrary.org/search.json')
    expect(url.searchParams.get('q')).toBe('dune')
  })

  it('looks up one work by its key', async () => {
    const fetch = mockFetch([doc])
    expect((await openLibrary.getDetails('OL893414W')).title).toBe('Dune')
    expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.get('q')).toBe(
      'key:/works/OL893414W',
    )
    await expect(openLibrary.getDetails('OL1A OR x')).rejects.toThrow(/Not an Open Library/)
  })

  it('reports a failed request', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 503 }))
    await expect(openLibrary.search('dune')).rejects.toThrow('Open Library answered 503')
  })
})
