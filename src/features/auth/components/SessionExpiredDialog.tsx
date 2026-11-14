import { Clock } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useAuthStore } from '@/store/authStore'

/** Shown when the backend ends the session (refresh token expired, revoked or reused). */
export function SessionExpiredDialog() {
  const expired = useAuthStore((s) => s.sessionExpired)
  const clear = useAuthStore((s) => s.clearSessionExpired)
  const navigate = useNavigate()
  const location = useLocation()

  const signInAgain = () => {
    clear()
    navigate('/login', { replace: true, state: { from: location.pathname + location.search } })
  }

  return (
    <Dialog open={expired} onOpenChange={(open) => !open && signInAgain()}>
      <DialogContent title="Your session has expired" size="sm" hideClose onEscapeKeyDown={(e) => e.preventDefault()} onPointerDownOutside={(e) => e.preventDefault()}>
        <div className="flex gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
            <Clock className="size-5" />
          </span>
          <p className="text-sm text-foreground">
            For your security you have been signed out. Sign in again to continue where you left off.
          </p>
        </div>
        <div className="mt-5 flex justify-end">
          <Button onClick={signInAgain}>Sign in again</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
