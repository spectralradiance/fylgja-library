import { ArrowLeft, ExternalLink, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { ItemPatch, Library } from '../../library/library.ts'
import { useLibrary, useLibraryVersion, useTags } from '../../library/LibraryContext.tsx'
import type { ExternalIds, Item } from '../../model/types.ts'
import { Cover } from '../../ui/Cover.tsx'
import { RatingInput, StatusPicker, TagEditor, fieldClass } from '../../ui/controls.tsx'
import { ROLE_LABEL, TYPE_LABEL } from '../../ui/labels.ts'

/** Where each source shows this item. */
export function sourceLinks(ids: ExternalIds): { label: string; url: string }[] {
  const links: { label: string; url: string }[] = []
  if (ids.openLibrary)
    links.push({ label: 'Open Library', url: `https://openlibrary.org/works/${ids.openLibrary}` })
  if (ids.musicBrainz)
    links.push({
      label: 'MusicBrainz',
      url: `https://musicbrainz.org/release-group/${ids.musicBrainz}`,
    })
  if (ids.tmdb) links.push({ label: 'TMDB', url: `https://www.themoviedb.org/${ids.tmdb}` })
  return links
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function ItemPage() {
  const { id = '' } = useParams()
  const library = useLibrary()
  useLibraryVersion()
  const item = library.getItem(id)

  if (!item)
    return (
      <p className="text-[var(--muted)]">
        That item isn’t in your library.{' '}
        <Link to="/library" className="underline">
          Back to the library
        </Link>
      </p>
    )
  // Keyed by item, so drafts reset when moving to another item.
  return <ItemView key={item.id} item={item} />
}

function ItemView({ item }: { item: Item }) {
  const library = useLibrary()
  const navigate = useNavigate()
  const tags = useTags()
  const [error, setError] = useState<string | null>(null)
  const credits = library.creditsOf(item)

  const update = (patch: ItemPatch) =>
    library.update(item.id, patch).then(
      () => setError(null),
      (e: unknown) => setError(message(e)),
    )

  return (
    <article>
      <Link
        to="/library"
        className="mb-4 inline-flex items-center gap-1 text-sm text-[var(--muted)] hover:text-[var(--fg)]"
      >
        <ArrowLeft aria-hidden size={16} />
        Library
      </Link>

      <header className="flex gap-4">
        <Cover url={item.coverUrl} title={item.title} type={item.type} />
        <div className="min-w-0">
          <h1 className="text-xl font-semibold">{item.title}</h1>
          <p className="text-[var(--muted)]">
            {[TYPE_LABEL[item.type], item.year].filter(Boolean).join(' · ')}
          </p>
          {credits.length > 0 && (
            <p className="mt-1 text-sm">
              {credits.map(({ person, role }, i) => (
                <span key={person.id}>
                  {i > 0 && ', '}
                  {person.name}
                  <span className="text-[var(--muted)]"> ({ROLE_LABEL[role].toLowerCase()})</span>
                </span>
              ))}
            </p>
          )}
          <p className="mt-2 flex flex-wrap gap-3 text-xs">
            {sourceLinks(item.externalIds).map((l) => (
              <a
                key={l.url}
                href={l.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[var(--muted)] underline"
              >
                {l.label}
                <ExternalLink aria-hidden size={12} />
              </a>
            ))}
          </p>
        </div>
      </header>

      {error && (
        <p role="alert" className="mt-4 rounded-md border border-[var(--border)] p-3 text-sm">
          {error}
        </p>
      )}

      <dl className="mt-6 space-y-5">
        <div>
          <dt className="mb-1.5 text-sm font-medium">Status</dt>
          <dd>
            <StatusPicker
              type={item.type}
              value={item.status}
              onChange={(status) => void update({ status })}
            />
          </dd>
        </div>
        <div>
          <dt className="mb-1 text-sm font-medium">Rating</dt>
          <dd>
            <RatingInput value={item.rating} onChange={(rating) => void update({ rating })} />
          </dd>
        </div>
        <div>
          <dt className="mb-1.5 text-sm font-medium">Tags</dt>
          <dd className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5">
            <TagEditor
              tags={item.tags}
              suggestions={tags.map((t) => t.name)}
              onChange={(next) => void update({ tags: next })}
            />
          </dd>
        </div>
        <div>
          <dt className="mb-1.5 text-sm font-medium">
            <label htmlFor="notes">Notes</label>
          </dt>
          <dd>
            <NotesField item={item} onError={setError} />
          </dd>
        </div>
      </dl>

      <DetailsEditor item={item} onSaved={() => setError(null)} />

      <DeleteButton
        onDelete={async () => {
          try {
            await library.remove(item.id)
            void navigate('/library', { replace: true })
          } catch (e) {
            setError(message(e))
          }
        }}
      />
    </article>
  )
}

/** Saves notes unless they're unchanged or the item is gone; null when there's nothing to do. */
function saveNotes(library: Library, id: string, text: string) {
  const current = library.getItem(id)
  if (!current || text === (current.notes ?? '')) return null
  return library.update(id, { notes: text })
}

/** Notes save themselves a moment after typing stops, on leaving the field, and on leaving the page. */
function NotesField({ item, onError }: { item: Item; onError: (e: string | null) => void }) {
  const library = useLibrary()
  const itemId = item.id
  const [draft, setDraft] = useState(item.notes ?? '')
  const [state, setState] = useState<'idle' | 'dirty' | 'saving' | 'saved'>('idle')
  /** Typed text not yet sent to the library, and the timer that will send it. */
  const pending = useRef<{ text: string; timer: ReturnType<typeof setTimeout> } | null>(null)

  const commit = (text: string) => {
    if (pending.current) clearTimeout(pending.current.timer)
    pending.current = null
    const saving = saveNotes(library, itemId, text)
    if (!saving) {
      setState((s) => (s === 'dirty' ? 'saved' : s))
      return
    }
    setState('saving')
    saving.then(
      () => {
        setState(pending.current ? 'dirty' : 'saved')
        onError(null)
      },
      (e: unknown) => {
        setState('dirty')
        onError(message(e))
      },
    )
  }

  useEffect(
    () => () => {
      const unsaved = pending.current
      if (unsaved) {
        clearTimeout(unsaved.timer)
        void saveNotes(library, itemId, unsaved.text)?.catch(() => {})
      }
    },
    [library, itemId],
  )

  return (
    <div>
      <textarea
        id="notes"
        rows={5}
        value={draft}
        onChange={(e) => {
          const text = e.target.value
          setDraft(text)
          setState('dirty')
          if (pending.current) clearTimeout(pending.current.timer)
          pending.current = { text, timer: setTimeout(() => commit(text), 800) }
        }}
        onBlur={() => commit(draft)}
        className={`${fieldClass} w-full`}
        placeholder="Thoughts, quotes, where you heard about it…"
      />
      <p className="mt-1 h-4 text-xs text-[var(--muted)]" aria-live="polite">
        {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : ''}
      </p>
    </div>
  )
}

/** Title, year and cover, for fixing what the source got wrong. */
function DetailsEditor({ item, onSaved }: { item: Item; onSaved: () => void }) {
  const library = useLibrary()
  const [title, setTitle] = useState(item.title)
  const [year, setYear] = useState(item.year?.toString() ?? '')
  const [coverUrl, setCoverUrl] = useState(item.coverUrl ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const sourced = Object.keys(item.externalIds).length > 0

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const y = year.trim() === '' ? null : Number(year)
    if (y !== null && !Number.isInteger(y)) {
      setError('The year must be a whole number.')
      return
    }
    try {
      await library.update(item.id, { title, year: y, coverUrl: coverUrl.trim() || null })
      setError(null)
      setSaved(true)
      onSaved()
    } catch (err) {
      setError(message(err))
      setSaved(false)
    }
  }

  return (
    <details className="mt-8 rounded-md border border-[var(--border)] p-3">
      <summary className="cursor-pointer text-sm font-medium">Edit details</summary>
      <form onSubmit={(e) => void submit(e)} className="mt-3 grid gap-3 text-sm">
        <label className="grid gap-1">
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={fieldClass} />
        </label>
        <label className="grid gap-1">
          Year
          <input
            value={year}
            inputMode="numeric"
            onChange={(e) => setYear(e.target.value)}
            className={`${fieldClass} w-28`}
          />
        </label>
        <label className="grid gap-1">
          Cover image address
          <input
            value={coverUrl}
            type="url"
            onChange={(e) => setCoverUrl(e.target.value)}
            className={fieldClass}
            placeholder="https://…"
          />
        </label>
        {sourced && (
          <p className="text-xs text-[var(--muted)]">
            {item.editedFields.length > 0
              ? `You’ve changed: ${item.editedFields.join(', ')}. `
              : ''}
            Fields you change here are kept if the details are refreshed from the source.
          </p>
        )}
        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="rounded-md bg-[var(--accent)] px-4 py-1.5 font-medium text-[var(--accent-fg)]"
          >
            Save details
          </button>
          <span aria-live="polite">{error ?? (saved ? 'Saved' : '')}</span>
        </div>
      </form>
    </details>
  )
}

function DeleteButton({ onDelete }: { onDelete: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="mt-8 flex items-center gap-3 text-sm">
      {confirming ? (
        <>
          <span>Remove this from your library?</span>
          <button
            type="button"
            onClick={() => void onDelete()}
            className="rounded-md bg-red-700 px-3 py-1.5 font-medium text-white"
          >
            Remove
          </button>
          <button type="button" onClick={() => setConfirming(false)} className="underline">
            Cancel
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex items-center gap-1.5 text-[var(--muted)] hover:text-[var(--fg)]"
        >
          <Trash2 aria-hidden size={16} />
          Remove from library
        </button>
      )}
    </div>
  )
}
