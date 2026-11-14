import { Building2, CircleCheck, ShieldCheck, UserCog, Users } from 'lucide-react'
import { StatCard } from '@/components/feedback/StatCard'
import { NotAvailable } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePlatformStats, useSocieties } from '@/features/societies/hooks'
import { useListParams } from '@/hooks/useListParams'
import { AuditLogTable } from '../components/AuditLogTable'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { useRangeFromFilters } from '../dateRange'
import { ComplaintReportSection, DeliveryReportSection, VisitorReportSection } from '../components/ReportSections'

export function PlatformReportsPage() {
  const list = useListParams()
  const stats = usePlatformStats()
  const societies = useSocieties({ size: 100, sort: 'name,asc', status: 'ACTIVE' })
  const tab = list.filters.tab === 'activity' ? 'activity' : 'societies'
  const societyId = list.filters.society ?? societies.data?.content[0]?.id
  const { preset, range } = useRangeFromFilters(list.filters)
  const reportRange = { ...range, societyId }
  const report = list.filters.report ?? 'visitors'
  const s = stats.data

  return (
    <>
      <PageHeader title="Platform reports" description="Platform totals, per-society reports and the platform-wide audit log." />
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <StatCard label="Societies" value={s?.totalSocieties} icon={Building2} loading={stats.isLoading} />
        <StatCard label="Active societies" value={s?.activeSocieties} icon={CircleCheck} tone="success" loading={stats.isLoading} />
        <StatCard label="Residents" value={s?.activeResidents} icon={Users} tone="accent" loading={stats.isLoading} />
        <StatCard label="Guards" value={s?.activeGuards} icon={ShieldCheck} loading={stats.isLoading} />
        <StatCard label="Society admins" value={s?.activeSocietyAdmins} icon={UserCog} tone="warning" loading={stats.isLoading} />
      </section>

      <Tabs value={tab} onValueChange={(v) => list.setFilter('tab', v === 'societies' ? undefined : v)} className="mt-6">
        <TabsList className="mb-4">
          <TabsTrigger value="societies">Society reports</TabsTrigger>
          <TabsTrigger value="activity">Platform activity</TabsTrigger>
        </TabsList>

        <TabsContent value="societies" className="mt-0 space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Report for one society</CardTitle>
                <CardDescription>Reports are per society; cross-society totals are not available from the backend.</CardDescription>
              </div>
            </CardHeader>
            <div className="flex flex-wrap items-center gap-2 px-5 pb-5 pt-3">
              <Select
                aria-label="Society"
                className="w-full sm:w-64"
                value={societyId ?? ''}
                onChange={(e) => list.setFilter('society', e.target.value)}
                options={(societies.data?.content ?? []).map((x) => ({ value: x.id, label: `${x.name} (${x.city})` }))}
                placeholder={societies.isLoading ? 'Loading societies…' : 'Select a society'}
              />
              <Select
                aria-label="Report"
                className="w-full sm:w-48"
                value={report}
                onChange={(e) => list.setFilter('report', e.target.value === 'visitors' ? undefined : e.target.value)}
                options={[{ value: 'visitors', label: 'Visitor activity' }, { value: 'deliveries', label: 'Delivery activity' }, { value: 'complaints', label: 'Complaint summary' }]}
              />
              <DateRangeFilter preset={preset} range={range} onChange={(p, r) => list.setFilters({ range: p === '7' ? undefined : p, from: p === 'custom' ? r.from : undefined, to: p === 'custom' ? r.to : undefined })} />
            </div>
          </Card>
          {societyId ? (
            report === 'deliveries' ? <DeliveryReportSection range={reportRange} /> : report === 'complaints' ? <ComplaintReportSection range={reportRange} /> : <VisitorReportSection range={reportRange} />
          ) : (
            <NotAvailable title="No active society to report on" />
          )}
        </TabsContent>

        <TabsContent value="activity" className="mt-0">
          <AuditLogTable platformWide />
        </TabsContent>
      </Tabs>
    </>
  )
}
