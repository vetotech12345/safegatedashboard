import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2, Circle, Pencil, Power } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { DetailList } from '@/components/feedback/DetailList'
import { ErrorState, PageSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { SocietyParkingSummary } from '@/features/parking/components/SocietyParkingSummary'
import { reportsApi } from '@/features/reports/api'
import { useSocietyStore } from '@/store/societyStore'
import { SUBSCRIPTION_PLAN_LABELS } from '@/types/labels'
import { cn } from '@/utils/cn'
import { formatDate, formatDateTime, formatNumber } from '@/utils/format'
import { AdminList } from '../components/AdminList'
import { SocietyStatusDialog } from '../components/SocietyDialogs'
import { useSociety, useSocietyAdmins } from '../hooks'

export function SocietyDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const society = useSociety(id)
  const admins = useSocietyAdmins(id)
  const selectSociety = useSocietyStore((s) => s.selectSociety)
  const [statusOpen, setStatusOpen] = useState(false)
  // Counts for the onboarding checklist (GET /admin/dashboard?societyId=…).
  const metrics = useQuery({
    queryKey: ['dashboard', id, 'onboarding'],
    queryFn: ({ signal }) => reportsApi.dashboard(id, signal),
    enabled: !!id && society.data?.status === 'ACTIVE',
  })

  if (society.isLoading) return <PageSkeleton />
  if (society.error || !society.data) return <ErrorState error={society.error} onRetry={() => society.refetch()} />
  const s = society.data
  const m = metrics.data

  const steps = [
    { label: 'Society created', done: true },
    { label: 'Administrator assigned', done: (admins.data?.length ?? 0) > 0 },
    { label: 'Towers and flats added', done: (m?.totalFlats ?? 0) > 0, detail: m ? `${formatNumber(m.totalFlats)} flats` : undefined },
    { label: 'Security guards registered', done: (m?.activeGuards ?? 0) > 0, detail: m ? `${m.activeGuards} active` : undefined },
    { label: 'Residents onboarded', done: (m?.activeResidents ?? 0) > 0, detail: m ? `${formatNumber(m.activeResidents)} residents · ${formatNumber(m.occupiedFlats)} occupied flats` : undefined },
  ]
  const doneCount = steps.filter((x) => x.done).length

  const openWorkspace = () => {
    selectSociety(s.id, s.name)
    toast.success(`Now managing ${s.name}`)
    navigate('/society/dashboard')
  }

  return (
    <>
      <PageHeader
        title={s.name}
        meta={<StatusBadge status={s.status} />}
        description={`${s.code} · ${s.city}, ${s.state}`}
        backTo="/admin/societies"
        backLabel="All societies"
        actions={
          <>
            <Button variant="outline" onClick={() => setStatusOpen(true)}>
              <Power /> Status & plan
            </Button>
            <Button variant="outline" asChild>
              <Link to={`/admin/societies/${s.id}/edit`}>
                <Pencil /> Edit
              </Link>
            </Button>
            <Button onClick={openWorkspace} disabled={s.status !== 'ACTIVE'} title={s.status !== 'ACTIVE' ? 'Activate the society first' : undefined}>
              Manage society <ArrowRight />
            </Button>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              <DetailList
                items={[
                  { label: 'Society code', value: <span className="font-mono">{s.code}</span> },
                  { label: 'Contact number', value: s.contactPhone },
                  { label: 'Contact email', value: s.contactEmail },
                  { label: 'Time zone', value: s.timeZone },
                  { label: 'Address', value: [s.addressLine1, s.addressLine2, `${s.city}, ${s.state} ${s.pinCode}`, s.country].filter(Boolean).join(', '), full: true },
                  { label: 'Created', value: formatDateTime(s.createdAt) },
                  { label: 'Last updated', value: formatDateTime(s.updatedAt) },
                ]}
              />
            </CardContent>
          </Card>
          <AdminList societyId={s.id} societyName={s.name} />
          {s.status === 'ACTIVE' && <SocietyParkingSummary societyId={s.id} />}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Subscription</CardTitle>
            </CardHeader>
            <CardContent>
              <DetailList
                columns={1}
                items={[
                  { label: 'Plan', value: <StatusBadge status={s.subscriptionPlan} labels={SUBSCRIPTION_PLAN_LABELS} /> },
                  { label: 'Valid until', value: formatDate(s.subscriptionValidUntil, 'No end date') },
                ]}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Onboarding</CardTitle>
                <CardDescription>
                  {doneCount} of {steps.length} steps complete
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <div className="mb-4 h-2 rounded-full bg-chart-track" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount} aria-label="Onboarding progress">
                <div className="h-2 rounded-full bg-chart-1 transition-[width]" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
              </div>
              {s.status !== 'ACTIVE' ? (
                <p className="text-sm text-muted-foreground">Activate the society to see its onboarding progress.</p>
              ) : metrics.isLoading ? (
                <div className="space-y-3">
                  {steps.map((x) => (
                    <Skeleton key={x.label} className="h-5 w-full" />
                  ))}
                </div>
              ) : (
                <ol className="space-y-3">
                  {steps.map((step) => (
                    <li key={step.label} className="flex items-start gap-2.5 text-sm">
                      {step.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                      <span>
                        <span className={cn(step.done ? 'text-heading' : 'text-muted-foreground')}>{step.label}</span>
                        {step.detail && <span className="block text-xs text-muted-foreground">{step.detail}</span>}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <SocietyStatusDialog society={s} open={statusOpen} onOpenChange={setStatusOpen} />
    </>
  )
}
