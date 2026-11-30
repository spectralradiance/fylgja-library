import { useState, type FormEvent } from 'react'
import { setTmdbKey, useTmdbKey } from '../../settings/tmdbKey.ts'
import { TMDB_NOTICE, tmdb } from '../../sources/tmdb.ts'

type Check = { state: 'idle' | 'checking' | 'saved' } | { state: 'error'; message: string }

export function SettingsPage() {
  const saved = useTmdbKey()
  const [draft, setDraft] = useState('')
  const [check, setCheck] = useState<Check>({ state: 'idle' })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const key = draft.trim()
    if (!key) return
    setCheck({ state: 'checking' })
    try {
      if (await tmdb.checkKey(key)) {
        setTmdbKey(key)
        setDraft('')
        setCheck({ state: 'saved' })
      } else setCheck({ state: 'error', message: 'TMDB didn’t accept that key.' })
    } catch (err) {
      setCheck({
        state: 'error',
        message: `Couldn’t reach TMDB to check it: ${err instanceof Error ? err.message : err}`,
      })
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-lg font-semibold">Settings</h1>

      <section className="mt-6">
        <h2 className="font-medium">TMDB key for film search</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          TMDB gives free keys for personal, non-commercial use. Create an account, then copy the
          API key or the read access token from{' '}
          <a
            href="https://www.themoviedb.org/settings/api"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            themoviedb.org/settings/api
          </a>
          . The key stays in this browser only; it isn’t saved with your library.
        </p>

        {saved ? (
          <div className="mt-3 flex items-center gap-3 text-sm">
            <span>A key is saved on this device.</span>
            <button
              type="button"
              className="underline"
              onClick={() => {
                setTmdbKey(null)
                setCheck({ state: 'idle' })
              }}
            >
              Remove it
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void submit(e)} className="mt-3 flex gap-2">
            <label htmlFor="tmdb-key" className="sr-only">
              TMDB key
            </label>
            <input
              id="tmdb-key"
              type="password"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="API key or read access token"
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={check.state === 'checking' || draft.trim() === ''}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-fg)] disabled:opacity-60"
            >
              {check.state === 'checking' ? 'Checking…' : 'Save'}
            </button>
          </form>
        )}
        <p className="mt-2 text-sm" aria-live="polite">
          {check.state === 'saved' && 'Saved. Film search is ready.'}
          {check.state === 'error' && check.message}
        </p>
        <p className="mt-4 text-xs text-[var(--muted)]">{TMDB_NOTICE}</p>
      </section>
    </div>
  )
}
