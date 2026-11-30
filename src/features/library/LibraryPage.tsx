import { Link } from 'react-router'
import { useItems } from '../../library/LibraryContext.tsx'
import type { Status } from '../../model/types.ts'
import { Cover } from '../../ui/Cover.tsx'

const STATUS_LABEL: Record<Status, string> = {
  todo: 'To do',
  'in-progress': 'In progress',
  done: 'Done',
}

export function LibraryPage() {
  const items = useItems()

  if (items.length === 0)
    return (
      <p className="text-[var(--muted)]">
        Your library is empty.{' '}
        <Link to="/" className="underline">
          Search for something
        </Link>{' '}
        to add one.
      </p>
    )

  return (
    <ul className="divide-y divide-[var(--border)]">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-4 py-3">
          <Cover url={item.coverUrl} title={item.title} type={item.type} />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{item.title}</p>
            <p className="text-sm text-[var(--muted)]">
              {[item.people.join(', '), item.year].filter(Boolean).join(' · ')}
            </p>
          </div>
          <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-xs text-[var(--muted)]">
            {STATUS_LABEL[item.status]}
          </span>
        </li>
      ))}
    </ul>
  )
}
