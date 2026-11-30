import '@fontsource-variable/inter'
import './index.css'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import initSqlJs from 'sql.js'
import sqlWasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { Library } from './library/library.ts'
import { LibraryProvider } from './library/LibraryContext.tsx'
import { router } from './router.tsx'
import { MemoryFileStore, OpfsFileStore, type FileStore } from './storage/fileStore.ts'

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 10 * 60_000, retry: 1, refetchOnWindowFocus: false } },
})

async function openFiles(): Promise<{ fs: FileStore; persistent: boolean }> {
  try {
    const fs = await OpfsFileStore.open()
    // Ask the browser not to clear the library under storage pressure. Not every browser
    // grants it; the files stay either way unless the user clears site data.
    void navigator.storage.persist?.()
    return { fs, persistent: true }
  } catch (e) {
    console.warn('No private file storage; the library will only last for this tab.', e)
    return { fs: new MemoryFileStore(), persistent: false }
  }
}

async function start() {
  const root = createRoot(document.getElementById('root')!)
  try {
    const [{ fs, persistent }, SQL] = await Promise.all([
      openFiles(),
      initSqlJs({ locateFile: () => sqlWasmUrl }),
    ])
    const library = await Library.open(fs, SQL)
    root.render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <LibraryProvider library={library} persistent={persistent}>
            <RouterProvider router={router} />
          </LibraryProvider>
        </QueryClientProvider>
      </StrictMode>,
    )
  } catch (e) {
    console.error(e)
    root.render(
      <p role="alert" style={{ padding: 16 }}>
        Fylgja couldn't open your library: {e instanceof Error ? e.message : String(e)}
      </p>,
    )
  }
}

void start()
