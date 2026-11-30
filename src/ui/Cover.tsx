import { BookOpen } from 'lucide-react'
import { useState } from 'react'

/** A cover shown from the source's own image service; never copied into the library. */
export function Cover({ url, title }: { url?: string; title: string }) {
  const [failed, setFailed] = useState(false)
  const box = 'h-24 w-16 shrink-0 rounded-sm border border-[var(--border)] bg-[var(--surface-2)]'
  if (!url || failed)
    return (
      <div className={`${box} flex items-center justify-center text-[var(--muted)]`}>
        <BookOpen aria-hidden size={20} />
      </div>
    )
  return (
    <img
      src={url}
      alt={`Cover of ${title}`}
      loading="lazy"
      className={`${box} object-cover`}
      onError={() => setFailed(true)}
    />
  )
}
