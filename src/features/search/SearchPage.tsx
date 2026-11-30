import { useQuery } from '@tanstack/react-query'
import { Check, Plus, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useItems, useLibrary } from '../../library/LibraryContext.tsx'
import { openLibrary } from '../../sources/openLibrary.ts'
import type { SearchResult } from '../../sources/provider.ts'
import { Cover } from '../../ui/Cover.tsx'

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q')?.trim() ?? ''
  const [draft, setDraft] = useState(q)

  const results = useQuery({
    queryKey: ['search', openLibrary.id, q],
    queryFn: ({ signal }) => openLibrary.search(q, signal),
    enabled: q !== '',
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const next = draft.trim()
    setParams(next ? { q: next } : {})
  }

  return (
    <div>
      <form onSubmit={submit} role="search" className="flex gap-2">
        <label htmlFor="q" className="sr-only">
          Search books
        </label>
        <input
          id="q"
          type="search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Search books by title or author"
          autoComplete="off"
          className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
        />
        <button
          type="submit"
          className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 font-medium text-[var(--accent-fg)]"
        >
          <Search aria-hidden size={16} />
          Search
        </button>
      </form>

      <div className="mt-6" aria-live="polite">
        {q === '' && (
          <p className="text-[var(--muted)]">
            Find a book and save it to your library with one click. Music and films come next.
          </p>
        )}
        {results.isPending && q !== '' && <p className="text-[var(--muted)]">Searching…</p>}
        {results.isError && (
          <p role="alert">
            Search failed: {results.error.message}.{' '}
            <button type="button" className="underline" onClick={() => void results.refetch()}>
              Try again
            </button>
          </p>
        )}
        {results.data?.length === 0 && (
          <p className="text-[var(--muted)]">Nothing found for “{q}”.</p>
        )}
        {results.data && results.data.length > 0 && (
          <ul className="divide-y divide-[var(--border)]">
            {results.data.map((r) => (
              <ResultRow key={r.sourceId} result={r} />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function ResultRow({ result }: { result: SearchResult }) {
  const library = useLibrary()
  useItems() // re-render when the library changes, so "Saved" stays current
  const savedId = library.findItem({ openLibrary: result.sourceId })
  const [state, setState] = useState<{ saving: boolean; error?: string }>({ saving: false })

  const save = async () => {
    setState({ saving: true })
    try {
      await library.save(await openLibrary.getDetails(result.sourceId))
      setState({ saving: false })
    } catch (e) {
      setState({ saving: false, error: e instanceof Error ? e.message : String(e) })
    }
  }

  return (
    <li className="flex items-center gap-4 py-3">
      <Cover url={result.coverUrl} title={result.title} />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{result.title}</p>
        <p className="text-sm text-[var(--muted)]">
          {[result.byline, result.year].filter(Boolean).join(' · ')}
        </p>
        {state.error && (
          <p role="alert" className="mt-1 text-sm">
            Couldn't save: {state.error}
          </p>
        )}
      </div>
      {savedId ? (
        <Link
          to="/library"
          className="flex items-center gap-1 rounded-md px-3 py-1.5 text-sm text-[var(--muted)]"
        >
          <Check aria-hidden size={16} />
          Saved
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => void save()}
          disabled={state.saving}
          className="flex items-center gap-1 rounded-md border border-[var(--border)] px-3 py-1.5 text-sm font-medium hover:border-[var(--accent)] disabled:opacity-60"
        >
          <Plus aria-hidden size={16} />
          {state.saving ? 'Saving…' : 'Save'}
        </button>
      )}
    </li>
  )
}
