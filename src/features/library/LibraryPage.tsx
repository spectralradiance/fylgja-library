import { Plus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { useItems, useLibrary, useLibraryVersion, useTags } from '../../library/LibraryContext.tsx'
import { SORTS, type ItemFilter, type Sort } from '../../library/sqlIndex.ts'
import { MEDIA_TYPES, STATUSES, type MediaType, type Status } from '../../model/types.ts'
import { MEDIA_LABELS } from '../../sources/index.ts'
import { Cover } from '../../ui/Cover.tsx'
import { Stars, fieldClass } from '../../ui/controls.tsx'
import { STATUS_LABEL, STATUS_LABEL_ANY } from '../../ui/labels.ts'

const SORT_LABEL: Record<Sort, string> = {
  added: 'Recently added',
  title: 'Title',
  year: 'Year',
  rating: 'Rating',
}

const pick = <T extends string>(values: readonly T[], v: string | null): T | undefined =>
  values.includes(v as T) ? (v as T) : undefined

export function LibraryPage() {
  const library = useLibrary()
  const version = useLibraryVersion()
  const total = useItems().length
  const tags = useTags()
  const [params, setParams] = useSearchParams()

  const filter: ItemFilter = {
    type: pick(MEDIA_TYPES, params.get('type')),
    status: pick(STATUSES, params.get('status')),
    tag: params.get('tag') || undefined,
    text: params.get('q') || undefined,
    sort: pick(SORTS, params.get('sort')),
  }
  // Re-run on every render: the query is a few milliseconds of SQLite, and `version`
  // above re-renders this page whenever the library changes.
  void version
  const items = library.query(filter)

  const set = (name: string, value: string | undefined) => {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true })
  }

  if (total === 0)
    return (
      <div className="text-[var(--muted)]">
        <p>
          Your library is empty.{' '}
          <Link to="/" className="underline">
            Search for something
          </Link>{' '}
          to add it, or{' '}
          <Link to="/add" className="underline">
            add one by hand
          </Link>
          .
        </p>
      </div>
    )

  const filtered = Boolean(filter.type || filter.status || filter.tag || filter.text)

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="search" aria-label="Filter the library">
        <input
          type="search"
          aria-label="Find in library"
          placeholder="Find by title, name or notes"
          value={params.get('q') ?? ''}
          onChange={(e) => set('q', e.target.value)}
          className={`${fieldClass} min-w-0 flex-1 basis-56`}
        />
        <select
          aria-label="Media type"
          value={filter.type ?? ''}
          onChange={(e) => set('type', e.target.value)}
          className={fieldClass}
        >
          <option value="">All media</option>
          {MEDIA_TYPES.map((t) => (
            <option key={t} value={t}>
              {MEDIA_LABELS[t].plural}
            </option>
          ))}
        </select>
        <select
          aria-label="Status"
          value={filter.status ?? ''}
          onChange={(e) => set('status', e.target.value)}
          className={fieldClass}
        >
          <option value="">Any status</option>
          {STATUSES.map((s: Status) => (
            <option key={s} value={s}>
              {filter.type ? STATUS_LABEL[filter.type][s] : STATUS_LABEL_ANY[s]}
            </option>
          ))}
        </select>
        {tags.length > 0 && (
          <select
            aria-label="Tag"
            // The URL may spell the tag in another case; show the matching option.
            value={tags.find((t) => t.name.toLowerCase() === filter.tag?.toLowerCase())?.name ?? ''}
            onChange={(e) => set('tag', e.target.value)}
            className={fieldClass}
          >
            <option value="">Any tag</option>
            {tags.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name} ({t.count})
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Sort by"
          value={filter.sort ?? 'added'}
          onChange={(e) => set('sort', e.target.value === 'added' ? undefined : e.target.value)}
          className={fieldClass}
        >
          {SORTS.map((s) => (
            <option key={s} value={s}>
              {SORT_LABEL[s]}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-3 flex items-center justify-between text-sm text-[var(--muted)]">
        <span aria-live="polite">
          {filtered ? `${items.length} of ${total}` : `${total} ${total === 1 ? 'item' : 'items'}`}
          {filtered && (
            <button
              type="button"
              className="ml-2 underline"
              onClick={() => {
                const sort = params.get('sort')
                setParams(sort ? { sort } : {}, { replace: true })
              }}
            >
              Clear filters
            </button>
          )}
        </span>
        <Link to="/add" className="inline-flex items-center gap-1 hover:text-[var(--fg)]">
          <Plus aria-hidden size={16} />
          Add by hand
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="mt-6 text-[var(--muted)]">Nothing matches these filters.</p>
      ) : (
        <ul className="mt-2 divide-y divide-[var(--border)]">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                to={`/item/${item.id}`}
                className="flex items-center gap-4 py-3 hover:bg-[var(--surface-2)]/40"
              >
                <Cover url={item.coverUrl} title={item.title} type={item.type} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{item.title}</p>
                  <p className="text-sm text-[var(--muted)]">
                    {[item.people.join(', '), item.year].filter(Boolean).join(' · ')}
                  </p>
                  {(item.rating || item.tags.length > 0) && (
                    <p className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Stars value={item.rating} />
                      {item.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-xs"
                        >
                          {t}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
                <span className="shrink-0 rounded-full border border-[var(--border)] px-2.5 py-0.5 text-xs text-[var(--muted)]">
                  {STATUS_LABEL[item.type as MediaType][item.status]}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
