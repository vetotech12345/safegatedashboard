import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Label, Textarea } from '@/components/ui/input'
import { useUpdateUserStatus } from '@/features/societies/hooks'
import { errorMessage } from '@/services/apiError'

/**
 * Super admin only: PATCH /users/{id}/status. The account status is not part of the resident or
 * guard responses, so both actions are offered; the backend applies whichever is chosen.
 */
export function AccountStatusDialog({ userId, name, open, onOpenChange }: { userId: string; name: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const mutation = useUpdateUserStatus()
  const [reason, setReason] = useState('')
  const run = (status: 'ACTIVE' | 'INACTIVE') =>
    mutation.mutate(
      { userId, status, reason: reason.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(status === 'ACTIVE' ? `${name}'s account activated` : `${name}'s account deactivated`)
          setReason('')
          onOpenChange(false)
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Account status · ${name}`} description="Deactivating blocks the person in every society and ends all of their sessions immediately." size="sm">
        <div className="space-y-1.5">
          <Label htmlFor="account-reason">Reason <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Textarea id="account-reason" rows={2} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => run('ACTIVE')} loading={mutation.isPending && mutation.variables?.status === 'ACTIVE'}>Activate</Button>
          <Button variant="destructive" onClick={() => run('INACTIVE')} loading={mutation.isPending && mutation.variables?.status === 'INACTIVE'}>Deactivate</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
