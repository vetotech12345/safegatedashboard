import { AlertTriangle, Compass } from 'lucide-react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { Button } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { reportError } from '@/services/errorReporting'

export function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-surface-muted text-muted-foreground">
        <Compass className="size-7" />
      </div>
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 max-w-md text-muted-foreground">The page you're looking for doesn't exist or has moved.</p>
      <Button asChild className="mt-6">
        <Link to="/">Back to dashboard</Link>
      </Button>
    </div>
  )
}

/** Unexpected render errors and failed page-chunk loads (e.g. after a new deploy). */
export function RouteErrorPage() {
  const error = useRouteError()
  useDocumentTitle('Something went wrong')
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />
  reportError(error)
  const chunkError = error instanceof Error && /dynamically imported module|Importing a module script failed/i.test(error.message)
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-danger-soft text-danger">
        <AlertTriangle className="size-7" />
      </div>
      <h1 className="text-2xl font-semibold">{chunkError ? 'A new version is available' : 'Something went wrong'}</h1>
      <p className="mt-2 max-w-md text-muted-foreground">
        {chunkError
          ? 'Reload the page to get the latest version of the dashboard.'
          : 'An unexpected error occurred. Reload the page, and contact support if it keeps happening.'}
      </p>
      <div className="mt-6 flex gap-2">
        <Button onClick={() => window.location.reload()}>Reload</Button>
        <Button variant="outline" asChild>
          <a href="/">Go to dashboard</a>
        </Button>
      </div>
    </div>
  )
}
