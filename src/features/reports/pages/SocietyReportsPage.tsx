import { Printer } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { formatDate } from '@/utils/format'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { useRangeFromFilters } from '../dateRange'
import { GuardActivitySection, OccupancySection } from '../components/OperationsSections'
import { ComplaintReportSection, DeliveryReportSection, VisitorReportSection } from '../components/ReportSections'

const TABS = [
  { id: 'visitors', label: 'Visitor activity', ranged: true },
  { id: 'deliveries', label: 'Delivery activity', ranged: true },
  { id: 'complaints', label: 'Complaint summary', ranged: true },
  { id: 'guards', label: 'Guard activity', ranged: false },
  { id: 'occupancy', label: 'Occupancy', ranged: false },
]

export function SocietyReportsPage() {
  const { societyName } = useAccess()
  const list = useListParams()
  const tab = TABS.some((t) => t.id === list.filters.tab) ? list.filters.tab : 'visitors'
  const { preset, range } = useRangeFromFilters(list.filters)
  const ranged = TABS.find((t) => t.id === tab)!.ranged

  return (
    <>
      <PageHeader
        title="Reports"
        description={`${societyName ?? 'Society'} · ${ranged ? `${formatDate(range.from)} – ${formatDate(range.to)}` : 'current state'}`}
        actions={<Button variant="outline" onClick={() => window.print()}><Printer /> Print / save as PDF</Button>}
      />
      <Tabs value={tab} onValueChange={(v) => list.setFilter('tab', v === 'visitors' ? undefined : v)}>
        <div className="no-print mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <TabsList>
            {TABS.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}
          </TabsList>
          {ranged && (
            <DateRangeFilter
              preset={preset}
              range={range}
              onChange={(p, r) => list.setFilters({ range: p === '7' ? undefined : p, from: p === 'custom' ? r.from : undefined, to: p === 'custom' ? r.to : undefined })}
            />
          )}
        </div>
        <TabsContent value="visitors" className="mt-0"><VisitorReportSection range={range} /></TabsContent>
        <TabsContent value="deliveries" className="mt-0"><DeliveryReportSection range={range} /></TabsContent>
        <TabsContent value="complaints" className="mt-0"><ComplaintReportSection range={range} /></TabsContent>
        <TabsContent value="guards" className="mt-0"><GuardActivitySection /></TabsContent>
        <TabsContent value="occupancy" className="mt-0"><OccupancySection /></TabsContent>
      </Tabs>
    </>
  )
}
