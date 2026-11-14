import { Building2, CalendarClock, CircleOff, CircleCheck, Plus, ShieldCheck, UserCog, Users } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { BarList, Meter } from '@/components/charts/BarList'
import { ChartCard } from '@/components/charts/ChartCard'
import { TrendChart } from '@/components/charts/TrendChart'
import { StatCard } from '@/components/feedback/StatCard'
import { NotAvailable } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { usePlatformStats, useSocieties } from '@/features/societies/hooks'
import { useAuditLogs } from '@/features/reports/hooks'
import { SUBSCRIPTION_PLAN_LABELS } from '@/types/labels'
import { formatDate, formatMonth, formatRelative } from '@/utils/format'
import { useToday } from '@/hooks/useToday'
import { WidgetCard, WidgetRow } from '../components/Widgets'

/** Monthly society registrations for the last 6 months, derived from `createdAt` of the societies list. */
function registrationsByMonth(createdAt: string[]) {
  const months: { key: string; label: string; value: number }[] = []
  const now = new Date()
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: formatMonth(d), value: 0 })
  }
  for (const iso of createdAt) {
    const d = new Date(iso)
    const m = months.find((x) => x.key === `${d.getFullYear()}-${d.getMonth()}`)
    if (m) m.value += 1
  }
  return months
}

export function SuperAdminDashboardPage() {
  const stats = usePlatformStats()
  // Up to 100 societies (backend page limit) for the derived charts; enough for Phase 1.
  const societies = useSocieties({ size: 100, sort: 'createdAt,desc' })
  const activity = useAuditLogs({ size: 8 }, { platformWide: true })

  const list = useMemo(() => societies.data?.content ?? [], [societies.data])
  const today = useToday()
  const trend = useMemo(() => registrationsByMonth(list.map((s) => s.createdAt)), [list])
  const plans = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const s of list) counts[s.subscriptionPlan] = (counts[s.subscriptionPlan] ?? 0) + 1
    return Object.entries(counts).map(([key, value]) => ({ key, label: SUBSCRIPTION_PLAN_LABELS[key] ?? key, value }))
  }, [list])
  const expiring = useMemo(() => {
    const limit = new Date(`${today}T00:00:00`).getTime() + 30 * 86_400_000
    return list
      .filter((s) => s.status === 'ACTIVE' && s.subscriptionValidUntil && new Date(s.subscriptionValidUntil).getTime() <= limit)
      .sort((a, b) => (a.subscriptionValidUntil ?? '').localeCompare(b.subscriptionValidUntil ?? ''))
  }, [list, today])

  const s = stats.data
  return (
    <>
      <PageHeader
        title="Platform overview"
        description="Every society on MyGateApp at a glance."
        actions={
          <Button asChild>
            <Link to="/admin/societies/new">
              <Plus /> New society
            </Link>
          </Button>
        }
      />

      <section aria-label="Platform statistics" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard label="Total societies" value={s?.totalSocieties} icon={Building2} loading={stats.isLoading} to="/admin/societies" />
        <StatCard label="Active societies" value={s?.activeSocieties} icon={CircleCheck} tone="success" loading={stats.isLoading} to="/admin/societies?status=ACTIVE" />
        <StatCard label="Inactive societies" value={s?.inactiveSocieties} icon={CircleOff} tone="neutral" loading={stats.isLoading} to="/admin/societies?status=INACTIVE" />
        <StatCard label="Active residents" value={s?.activeResidents} icon={Users} tone="accent" loading={stats.isLoading} />
        <StatCard label="Active guards" value={s?.activeGuards} icon={ShieldCheck} tone="primary" loading={stats.isLoading} />
        <StatCard label="Society admins" value={s?.activeSocietyAdmins} icon={UserCog} tone="warning" loading={stats.isLoading} hint={s ? `${s.totalUsers} user accounts in total` : undefined} />
      </section>

      <NotAvailable title="Platform-wide visitor, complaint and approval counts are not available" className="mt-4">
        The backend's <code className="text-xs">/platform/stats</code> returns society and member counts only. Today's
        visitors, open complaints and pending approvals are shown per society (select a society).
      </NotAvailable>

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Society registrations"
          description="New societies per month, last 6 months"
          isLoading={societies.isLoading}
          isFetching={societies.isFetching}
          error={societies.error}
          onRetry={() => societies.refetch()}
          table={{ columns: ['Month', 'Societies'], rows: trend.map((t) => [t.label, t.value]) }}
        >
          <TrendChart data={trend} kind="column" valueLabel="societies" emptyText="No societies registered in the last 6 months." />
        </ChartCard>

        <ChartCard
          title="Society status"
          description="Active and inactive societies, by plan"
          isLoading={stats.isLoading || societies.isLoading}
          error={stats.error ?? societies.error}
          onRetry={() => { void stats.refetch(); void societies.refetch() }}
          table={s ? { columns: ['Group', 'Societies'], rows: [['Active', s.activeSocieties], ['Inactive', s.inactiveSocieties], ...plans.map((p) => [p.label, p.value] as [string, number])] } : undefined}
        >
          {s && (
            <div className="space-y-6">
              <Meter label="Active societies" value={s.activeSocieties} total={s.totalSocieties} hint={`${s.inactiveSocieties} inactive — their members cannot sign in`} />
              <div>
                <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">By subscription plan</p>
                <BarList items={plans} />
              </div>
            </div>
          )}
        </ChartCard>
      </section>

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <WidgetCard
          title="Recently created societies"
          viewAllTo="/admin/societies"
          isLoading={societies.isLoading}
          error={societies.error}
          onRetry={() => societies.refetch()}
          isEmpty={list.length === 0}
          emptyText="No societies yet."
        >
          <ul className="divide-y divide-border">
            {list.slice(0, 6).map((society) => (
              <WidgetRow key={society.id} to={`/admin/societies/${society.id}`}>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <Building2 className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-heading">{society.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {society.city} · added {formatRelative(society.createdAt)}
                  </span>
                </span>
                <StatusBadge status={society.status} />
              </WidgetRow>
            ))}
          </ul>
        </WidgetCard>

        <WidgetCard
          title="Pending administrative actions"
          description="Active subscriptions ending within 30 days"
          isLoading={societies.isLoading}
          error={societies.error}
          isEmpty={expiring.length === 0}
          emptyText="No subscriptions end in the next 30 days."
        >
          <ul className="divide-y divide-border">
            {expiring.map((society) => (
              <WidgetRow key={society.id} to={`/admin/societies/${society.id}`}>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning">
                  <CalendarClock className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-heading">{society.name}</span>
                  <span className="block text-xs text-muted-foreground">Ends {formatDate(society.subscriptionValidUntil)}</span>
                </span>
                <StatusBadge status={society.subscriptionPlan} labels={SUBSCRIPTION_PLAN_LABELS} />
              </WidgetRow>
            ))}
          </ul>
        </WidgetCard>

        <WidgetCard
          title="Recent platform activity"
          viewAllTo="/admin/reports"
          isLoading={activity.isLoading}
          error={activity.error}
          onRetry={() => activity.refetch()}
          isEmpty={activity.data?.content.length === 0}
          emptyText="No activity recorded yet."
        >
          <ul className="divide-y divide-border">
            {activity.data?.content.map((log) => (
              <WidgetRow key={log.id}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-heading">{log.summary}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {log.actorName ?? 'System'} · {formatRelative(log.occurredAt)}
                  </span>
                </span>
              </WidgetRow>
            ))}
          </ul>
        </WidgetCard>
      </section>
    </>
  )
}
