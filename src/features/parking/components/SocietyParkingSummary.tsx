import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { ErrorState } from '@/components/feedback/States'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatNumber } from '@/utils/format'
import { useParkingOverview, useParkingSettings } from '../hooks'

/**
 * Parking configuration and live counts of one society. On the platform society page a super admin passes the
 * society id; it is sent as X-Society-Id and validated by the backend.
 */
export function SocietyParkingSummary({ societyId, manageLink }: { societyId?: string; manageLink?: boolean }) {
  const settings = useParkingSettings(societyId)
  const overview = useParkingOverview({ societyIdOverride: societyId })
  const s = settings.data
  const o = overview.data
  return (
    <Card>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle>Parking</CardTitle>
          <CardDescription>Configuration and live counts from the parking module</CardDescription>
        </div>
        {manageLink && (
          <Link to="/society/parking/overview" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            Parking overview <ArrowRight className="size-3.5" />
          </Link>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {settings.isLoading || overview.isLoading ? (
          <Skeleton className="h-28 w-full rounded-lg" />
        ) : settings.error ? (
          <ErrorState error={settings.error} onRetry={() => settings.refetch()} compact />
        ) : (
          <>
            {s && (
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={s.visitorParkingEnabled ? 'success' : 'neutral'} dot>Visitor parking {s.visitorParkingEnabled ? 'on' : 'off'}</Badge>
                {s.visitorParkingEnabled && <Badge>{s.visitorParkingAutoApprove ? 'Auto-approve' : 'Office approval'} · max {s.maxVisitorParkingHours} h</Badge>}
                <Badge tone={s.paidParkingEnabled ? 'success' : 'neutral'} dot>Paid parking {s.paidParkingEnabled ? 'on' : 'off'}</Badge>
                <Badge tone={s.residentEntryRequiresPermit ? 'primary' : 'neutral'}>{s.residentEntryRequiresPermit ? 'Permit needed for entry' : 'Approval enough for entry'}</Badge>
                <Badge>Up to {s.maxVehiclesPerFlat} vehicles per flat</Badge>
              </div>
            )}
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Registered vehicles', o?.registeredVehicles],
                ['Parking slots', o?.slots.total ?? s?.capacity.totalSlots],
                ['Allocated slots', o?.slots.allocated],
                ['Available slots', o?.slots.available],
                ['Resident slots', s?.capacity.residentSlots],
                ['Visitor slots', s?.capacity.visitorSlots],
                ['Paid slots', s?.capacity.paidSlots],
                ['Vehicles inside', o?.vehiclesInside],
              ].map(([label, value]) => (
                <div key={label as string} className="rounded-lg bg-surface-muted px-3 py-2">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="tabular text-lg font-semibold text-heading">{formatNumber(value as number | undefined)}</dd>
                </div>
              ))}
            </dl>
            {overview.error && <p className="text-xs text-muted-foreground">Live counts are not available for this society right now.</p>}
          </>
        )}
      </CardContent>
    </Card>
  )
}
