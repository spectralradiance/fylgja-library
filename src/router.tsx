import { createBrowserRouter } from 'react-router'
import { LibraryPage } from './features/library/LibraryPage.tsx'
import { SearchPage } from './features/search/SearchPage.tsx'
import { SettingsPage } from './features/settings/SettingsPage.tsx'
import { AppShell, NotFound } from './ui/AppShell.tsx'

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <SearchPage /> },
      { path: 'library', element: <LibraryPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])
