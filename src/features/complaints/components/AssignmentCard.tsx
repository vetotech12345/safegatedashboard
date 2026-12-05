import { useState } from 'react'
import { toast } from 'sonner'
import { DetailList } from '@/components/feedback/DetailList'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label, Select, Textarea } from '@/components/ui/input'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { useComplaintAssignees, useUpdateComplaint } from '../hooks'
import type { Complaint, UpdateComplaintRequest } from '../types'

/**
 * Who handles a complaint and the remarks shown to the resident (PUT /complaints/{id}). Assigning needs
 * COMPLAINT_ASSIGN (to staff holding COMPLAINT_EDIT, listed by GET /complaints/assignees); remarks need
 * COMPLAINT_EDIT. Without either the card only shows the values. The parent remounts this card (via `key`) when the
 * saved values change.
 */
export function AssignmentCard({ complaint: c }: { complaint: Complaint }) {
  const { can } = useAccess()
  const canAssign = can('COMPLAINT_ASSIGN')
  const canEdit = can('COMPLAINT_EDIT')
  const assignees = useComplaintAssignees({ enabled: canAssign })
  const update = useUpdateComplaint(c.id)
  const [assignee, setAssignee] = useState(c.assignedTo?.id ?? '')
  const [adminRemarks, setAdminRemarks] = useState(c.adminRemarks ?? '')
  // The backend cannot unassign: choosing "Unassigned" again changes nothing.
  const assigneeChanged = canAssign && !!assignee && assignee !== (c.assignedTo?.id ?? '')
  const remarksChanged = canEdit && adminRemarks.trim() !== (c.adminRemarks ?? '')

  const options = (assignees.data ?? []).map((a) => ({ value: a.id, label: a.name }))
  // The current handler may have lost COMPLAINT_EDIT since; keep them in the list so the field shows who it is.
  if (c.assignedTo && !options.some((o) => o.value === c.assignedTo?.id)) options.unshift({ value: c.assignedTo.id, label: c.assignedTo.name })

  const save = () => {
    // Only what changed, so each part needs only its own permission. An empty string clears the remarks.
    const body: UpdateComplaintRequest = {}
    if (assigneeChanged) body.assignedToUserId = assignee
    if (remarksChanged) body.adminRemarks = adminRemarks.trim()
    update.mutate(body, { onSuccess: () => toast.success('Complaint updated'), onError: (e) => toast.error(errorMessage(e)) })
  }

  return (
    <Card>
      <CardHeader><CardTitle>Assignment</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {(!canAssign || !canEdit) && (
          <DetailList
            columns={1}
            items={[
              ...(!canAssign ? [{ label: 'Assigned to', value: c.assignedTo?.name ?? 'Unassigned' }] : []),
              ...(!canEdit ? [{ label: 'Admin remarks', value: c.adminRemarks ? <span className="whitespace-pre-line">{c.adminRemarks}</span> : '—' }] : []),
            ]}
          />
        )}
        {canAssign && (
          <div className="space-y-1.5">
            <Label htmlFor="assignee">Assigned to</Label>
            <Select
              id="assignee"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              options={options}
              placeholder={assignees.isLoading ? 'Loading…' : 'Unassigned'}
            />
            <p className="text-xs text-muted-foreground">Staff whose role may work on complaints (Complaints: Edit).</p>
          </div>
        )}
        {canEdit && (
          <div className="space-y-1.5">
            <Label htmlFor="admin-remarks">Admin remarks</Label>
            <Textarea id="admin-remarks" rows={3} maxLength={500} value={adminRemarks} onChange={(e) => setAdminRemarks(e.target.value)} placeholder="Shown to the resident with the complaint" />
          </div>
        )}
        {(canAssign || canEdit) && (
          <Button
            size="sm"
            className="w-full"
            disabled={!(assigneeChanged || remarksChanged) || c.status === 'CLOSED'}
            loading={update.isPending}
            onClick={save}
          >
            {canAssign ? 'Save assignment' : 'Save remarks'}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
