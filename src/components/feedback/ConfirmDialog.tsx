import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Label, Textarea } from '@/components/ui/input'

interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  confirmLabel?: string
  destructive?: boolean
  loading?: boolean
  /** Show an optional reason field (sent to the backend as `reason`). */
  reasonLabel?: string
  reasonRequired?: boolean
  onConfirm: (reason: string) => void
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive,
  loading,
  reasonLabel,
  reasonRequired,
  onConfirm,
}: ConfirmDialogProps) {
  const [reason, setReason] = useState('')
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setReason('')
        onOpenChange(next)
      }}
    >
      <DialogContent title={title} description={description} size="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            onConfirm(reason.trim())
          }}
        >
          {reasonLabel && (
            <div className="space-y-1.5">
              <Label htmlFor="confirm-reason">
                {reasonLabel} {!reasonRequired && <span className="font-normal text-muted-foreground">(optional)</span>}
              </Label>
              <Textarea
                id="confirm-reason"
                value={reason}
                maxLength={200}
                rows={3}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={destructive ? 'destructive' : 'default'}
              loading={loading}
              disabled={reasonRequired && !reason.trim()}
            >
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
