import { Library } from 'lucide-react'

export function App() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="flex items-center gap-3 text-3xl font-semibold">
        <Library aria-hidden className="text-[var(--accent)]" />
        Fylgja
      </h1>
      <p className="mt-4 text-[var(--muted)]">
        Search books, music and films, copy them into a library you own, and export it any time.
        Phase 1 starts here: books from Open Library, saved as plain files.
      </p>
    </main>
  )
}
