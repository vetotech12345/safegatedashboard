import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useOccupancyIndex } from '@/features/residents/hooks'

/**
 * Occupancy of one flat in a list. GET /flats sends `occupants: null`, so this reads the shared
 * index of active residents (one cached query for the whole page).
 */
export function FlatOccupancy({ flatId }: { flatId: string }) {
  const index = useOccupancyIndex()
  if (index.isLoading) return <Skeleton className="h-4 w-20" />
  if (index.error || !index.data) return <span className="text-muted-foreground">—</span>
  const active = index.data.byFlat.get(flatId) ?? []
  if (!active.length) {
    return <Badge tone="neutral">{index.data.complete ? 'Vacant' : 'No resident found'}</Badge>
  }
  const primary = active.find((r) => r.primary) ?? active[0]
  return (
    <span className="block min-w-0">
      <span className="block truncate text-heading">{primary.name || 'Name not set'}</span>
      <span className="text-xs text-muted-foreground">
        {primary.occupancy === 'TENANT' ? 'Tenant' : 'Owner'}
        {active.length > 1 ? ` · +${active.length - 1} more` : ''}
      </span>
    </span>
  )
}
