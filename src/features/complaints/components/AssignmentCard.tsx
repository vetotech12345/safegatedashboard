import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label, Select, Textarea } from '@/components/ui/input'
import { useSocietyAdmins } from '@/features/societies/hooks'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { useUpdateComplaint } from '../hooks'
import type { Complaint } from '../types'

/**
 * Assign a complaint to an administrator of the society and set remarks (PUT /complaints/{id}).
 * The parent remounts this card (via `key`) when the saved values change.
 */
export function AssignmentCard({ complaint: c }: { complaint: Complaint }) {
  const { societyId } = useAccess()
  const admins = useSocietyAdmins(societyId)
  const update = useUpdateComplaint(c.id)
  const [assignee, setAssignee] = useState(c.assignedTo?.id ?? '')
  const [adminRemarks, setAdminRemarks] = useState(c.adminRemarks ?? '')
  const changed = assignee !== (c.assignedTo?.id ?? '') || adminRemarks.trim() !== (c.adminRemarks ?? '')

  return (
    <Card>
      <CardHeader><CardTitle>Assignment</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="assignee">Assigned to</Label>
          <Select
            id="assignee"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            options={(admins.data ?? []).map((a) => ({ value: a.userId, label: a.name }))}
            placeholder={admins.isLoading ? 'Loading…' : 'Unassigned'}
          />
          <p className="text-xs text-muted-foreground">Complaints can be assigned to administrators of this society.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="admin-remarks">Admin remarks</Label>
          <Textarea id="admin-remarks" rows={3} maxLength={500} value={adminRemarks} onChange={(e) => setAdminRemarks(e.target.value)} placeholder="Shown to the resident with the complaint" />
        </div>
        <Button
          size="sm"
          className="w-full"
          disabled={!changed || c.status === 'CLOSED'}
          loading={update.isPending}
          onClick={() =>
            update.mutate(
              { assignedToUserId: assignee || null, adminRemarks: adminRemarks.trim() || null },
              { onSuccess: () => toast.success('Complaint updated'), onError: (e) => toast.error(errorMessage(e)) },
            )
          }
        >
          Save assignment
        </Button>
      </CardContent>
    </Card>
  )
}
