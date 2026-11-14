import { useQueryClient } from '@tanstack/react-query'
import { ShieldX } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useAuthStore } from '@/store/authStore'
import { homePathFor, signOut } from '../session'

export function UnauthorizedPage() {
  useDocumentTitle('Access denied')
  const user = useAuthStore((s) => s.user)
  const qc = useQueryClient()
  const navigate = useNavigate()
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-danger-soft text-danger">
        <ShieldX className="size-7" />
      </div>
      <h1 className="text-2xl font-semibold">You don't have access to this page</h1>
      <p className="mt-2 max-w-md text-muted-foreground">
        Your role doesn't include this area. If you think this is a mistake, ask a platform administrator to check your
        society assignment.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {user ? (
          <>
            <Button asChild>
              <Link to={homePathFor(user)}>Go to my dashboard</Link>
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                await signOut(qc)
                navigate('/login', { replace: true })
              }}
            >
              Sign out
            </Button>
          </>
        ) : (
          <Button asChild>
            <Link to="/login">Sign in</Link>
          </Button>
        )}
      </div>
    </div>
  )
}
