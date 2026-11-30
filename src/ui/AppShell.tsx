import { Library as LibraryIcon } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { useItems, useLibraryContext } from '../library/LibraryContext.tsx'
import { openLibrary } from '../sources/openLibrary.ts'

const tab = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-sm font-medium ${
    isActive
      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
      : 'text-[var(--muted)] hover:text-[var(--fg)]'
  }`

export function AppShell() {
  const { library, persistent } = useLibraryContext()
  const count = useItems().length
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4">
      <header className="flex items-center gap-4 py-5">
        <span className="flex items-center gap-2 text-xl font-semibold">
          <LibraryIcon aria-hidden className="text-[var(--accent)]" size={22} />
          Fylgja
        </span>
        <nav className="flex gap-1" aria-label="Main">
          <NavLink to="/" end className={tab}>
            Search
          </NavLink>
          <NavLink to="/library" className={tab}>
            Library{count > 0 && <span className="ml-1.5 opacity-75">{count}</span>}
          </NavLink>
        </nav>
      </header>

      {!persistent && (
        <p role="alert" className="mb-4 rounded-md border border-[var(--border)] p-3 text-sm">
          This browser can't store files for this site (private windows often can't), so your
          library will be lost when you close the tab.
        </p>
      )}
      {library.problems.length > 0 && (
        <details className="mb-4 rounded-md border border-[var(--border)] p-3 text-sm">
          <summary>
            {library.problems.length} library {library.problems.length === 1 ? 'file' : 'files'}{' '}
            couldn't be read and {library.problems.length === 1 ? 'was' : 'were'} skipped
          </summary>
          <ul className="mt-2 list-disc pl-5 text-[var(--muted)]">
            {library.problems.map((p) => (
              <li key={p.path}>
                <code>{p.path}</code>: {p.message}
              </li>
            ))}
          </ul>
        </details>
      )}

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="py-6 text-xs text-[var(--muted)]">
        <a href="https://openlibrary.org" className="underline" target="_blank" rel="noreferrer">
          {openLibrary.attribution}
        </a>
      </footer>
    </div>
  )
}

export function NotFound() {
  return <p className="py-8 text-[var(--muted)]">There's nothing at this address.</p>
}
