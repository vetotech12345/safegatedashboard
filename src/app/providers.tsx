import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { initSession } from '@/features/auth/session'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { createQueryClient } from '@/services/queryClient'
import { useUiStore } from '@/store/uiStore'

/** Applies the light/dark preference to <html> (the inline script in index.html does the first paint). */
function ThemeSync() {
  const theme = useUiStore((s) => s.theme)
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
  const dark = theme === 'dark' || (theme === 'system' && systemDark)
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0d0d0d' : '#1f1f1f')
  }, [dark])
  return null
}

function ThemedToaster() {
  const theme = useUiStore((s) => s.theme)
  return <Toaster position="top-right" richColors closeButton theme={theme} toastOptions={{ duration: 4000 }} />
}

export function AppProviders({ children, queryClient }: { children: ReactNode; queryClient?: QueryClient }) {
  const [client] = useState(() => queryClient ?? createQueryClient())
  useEffect(() => {
    void initSession(client)
  }, [client])
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={300}>
        <ThemeSync />
        {children}
        <ThemedToaster />
      </TooltipProvider>
    </QueryClientProvider>
  )
}
