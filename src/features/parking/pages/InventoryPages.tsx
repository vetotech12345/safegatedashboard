import { Ban, CarFront, CircleDot, Download, KeyRound, LayoutGrid, List, Pencil, Plus, Power, Rows3, SquareParking } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Meter } from '@/components/charts/BarList'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { StatCard } from '@/components/feedback/StatCard'
import { EmptyState, ErrorState, InlineAlert, PageSkeleton } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { ExportButton } from '@/components/tables/ExportButton'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { errorMessage } from '@/services/apiError'
import { optionsFrom } from '@/types/labels'
import { cn } from '@/utils/cn'
import { downloadCsv } from '@/utils/csv'
import { formatNumber } from '@/utils/format'
import { SLOT_VIEW_LABELS, slotView, type SlotView } from '../display'
import { AreaFormDialog, BulkSlotsDialog, SlotActionsLayer, SlotFormDialog } from '../components/InventoryDialogs'
import { Plate, VehicleTypeLabel } from '../components/ParkingBits'
import { SlotGrid, SlotLegend } from '../components/SlotGrid'
import { useAllSlots, useOccupancy, useParkingArea, useParkingAreas, useSlots, useUpdateArea } from '../hooks'
import { ALLOCATION_TYPE_LABELS, OPERATIONAL_STATUS_LABELS, PARKING_USAGE_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import type { ParkingArea, ParkingSlot, ParkingUsage, SlotOperationalStatus, VehicleType } from '../types'

/** Areas ⇄ all slots switcher (one navigation entry covers both). */
function InventoryTabs() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  return (
    <Tabs value={pathname.startsWith('/society/parking/slots') ? 'slots' : 'areas'} onValueChange={(v) => navigate(v === 'slots' ? '/society/parking/slots' : '/society/parking/areas')}>
      <TabsList className="mb-4">
        <TabsTrigger value="areas">Parking areas</TabsTrigger>
        <TabsTrigger value="slots">All slots</TabsTrigger>
      </TabsList>
    </Tabs>
  )
}

function useAreaToggle() {
  const update = useUpdateArea()
  const [area, setArea] = useState<ParkingArea | null>(null)
  const dialog = (
    <ConfirmDialog
      open={!!area}
      onOpenChange={(o) => !o && setArea(null)}
      title={area?.status === 'ACTIVE' ? `Deactivate ${area?.name}?` : `Activate ${area?.name}?`}
      description={area?.status === 'ACTIVE' ? 'Its slots can no longer be allocated or used for new entries. Existing records are kept.' : 'Its in-service slots can be allocated and used again.'}
      confirmLabel={area?.status === 'ACTIVE' ? 'Deactivate area' : 'Activate area'}
      destructive={area?.status === 'ACTIVE'}
      loading={update.isPending}
      onConfirm={() =>
        area &&
        update.mutate(
          { id: area.id, body: { status: area.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' } },
          { onSuccess: (a) => { toast.success(`${a.name} ${a.status === 'ACTIVE' ? 'activated' : 'deactivated'}`); setArea(null) }, onError: (e) => toast.error(errorMessage(e)) },
        )
      }
    />
  )
  return { open: setArea, dialog }
}

// ================================================================ areas

export function ParkingAreasPage() {
  const { can } = useAccess()
  const areas = useParkingAreas(true)
  const occupancy = useOccupancy()
  const toggle = useAreaToggle()
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<ParkingArea | null>(null)
  const [creating, setCreating] = useState(false)
  const [addingSlot, setAddingSlot] = useState(false)
  const [bulk, setBulk] = useState(false)
  const canManage = can('PARKING_INVENTORY_MANAGE')
  const allocatedByArea = new Map((occupancy.data?.areas ?? []).map((a) => [a.area.id, a.slots.allocated]))
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...(areas.data ?? [])]
      .filter((a) => !q || a.name.toLowerCase().includes(q) || a.code.toLowerCase().includes(q) || (a.level ?? '').toLowerCase().includes(q))
      .sort((a, b) => Number(b.status === 'ACTIVE') - Number(a.status === 'ACTIVE') || a.name.localeCompare(b.name))
  }, [areas.data, search])

  return (
    <>
      <PageHeader
        title="Parking areas & slots"
        description="Basements, visitor bays, paid bays and society-reserved areas. Counts are live from the server."
        actions={
          canManage && (
            <>
              <Button variant="outline" onClick={() => setBulk(true)} disabled={!areas.data?.length}>
                <Rows3 /> Bulk create slots
              </Button>
              <Button variant="outline" onClick={() => setAddingSlot(true)} disabled={!areas.data?.length}>
                <Plus /> Add slot
              </Button>
              <Button onClick={() => setCreating(true)}>
                <Plus /> Add area
              </Button>
            </>
          )
        }
      />
      <InventoryTabs />
      <TableToolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search area name, code or level…" label="Search areas" />
      </TableToolbar>
      {areas.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-52 rounded-xl" />)}
        </div>
      ) : areas.error ? (
        <Card><ErrorState error={areas.error} onRetry={() => areas.refetch()} /></Card>
      ) : !filtered.length ? (
        <Card>
          <EmptyState
            title={search ? 'No matching areas' : 'No parking areas yet'}
            description={search ? 'Try another name or code.' : 'Create an area such as "Basement 1" or "Visitor parking", then add its slots.'}
            filtered={!!search}
            action={!search && canManage ? <Button onClick={() => setCreating(true)}><Plus /> Add area</Button> : undefined}
          />
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Parking areas">
          {filtered.map((a) => {
            const inService = a.totalSlots - a.outOfServiceSlots
            return (
              <li key={a.id}>
                <Card className={cn('flex h-full flex-col', a.status !== 'ACTIVE' && 'opacity-75')}>
                  <CardContent className="flex-1 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link to={`/society/parking/areas/${a.id}`} className="text-base font-semibold text-heading hover:underline">{a.name}</Link>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {a.code}{a.level ? ` · Level ${a.level}` : ''} · {a.vehicleTypes.map((t) => VEHICLE_TYPE_LABELS[t]).join(', ')}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Badge tone={a.status === 'ACTIVE' ? 'success' : 'neutral'} dot>{a.status === 'ACTIVE' ? 'Active' : 'Inactive'}</Badge>
                        <Badge>{PARKING_USAGE_LABELS[a.usage]}</Badge>
                      </div>
                    </div>
                    <Meter label="Occupied now" value={a.occupiedSlots} total={inService} hint={inService ? `${Math.round((a.occupiedSlots / inService) * 100)}% of in-service slots` : 'No slots in service'} />
                    <dl className="grid grid-cols-4 gap-2 text-center">
                      {[
                        ['Slots', a.totalSlots],
                        ['Available', a.availableSlots],
                        ['Allocated', allocatedByArea.get(a.id)],
                        ['Out of service', a.outOfServiceSlots],
                      ].map(([label, value]) => (
                        <div key={label as string} className="rounded-lg bg-surface-muted px-1 py-2">
                          <dd className="tabular text-base font-semibold text-heading">{formatNumber(value as number | undefined)}</dd>
                          <dt className="text-[11px] text-muted-foreground">{label}</dt>
                        </div>
                      ))}
                    </dl>
                    {a.notes && <p className="text-sm text-muted-foreground">{a.notes}</p>}
                  </CardContent>
                  <div className="flex flex-wrap gap-2 border-t border-border px-5 py-3">
                    <Button size="sm" asChild>
                      <Link to={`/society/parking/areas/${a.id}`}><LayoutGrid /> Slot layout</Link>
                    </Button>
                    {canManage && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => setEditing(a)}><Pencil /> Edit</Button>
                        <Button size="sm" variant="ghost" onClick={() => toggle.open(a)}><Power /> {a.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</Button>
                      </>
                    )}
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
      <AreaFormDialog area={editing} open={creating || !!editing} onOpenChange={(o) => { if (!o) { setCreating(false); setEditing(null) } }} />
      <SlotFormDialog areas={areas.data ?? []} open={addingSlot} onOpenChange={setAddingSlot} />
      <BulkSlotsDialog areas={areas.data ?? []} open={bulk} onOpenChange={setBulk} />
      {toggle.dialog}
    </>
  )
}

// ================================================================ slot table (shared)

const sCol = columnHelper<ParkingSlot>()

function useSlotColumns(onOpen: (slot: ParkingSlot) => void, showArea: boolean) {
  return useMemo<Columns<ParkingSlot>>(
    () => [
      sCol.accessor('number', {
        header: 'Slot',
        cell: ({ row }) => (
          <button type="button" className="text-left font-semibold text-heading hover:underline" onClick={() => onOpen(row.original)}>
            {row.original.number}
            {showArea && <span className="block text-xs font-normal text-muted-foreground">{row.original.area.name}</span>}
          </button>
        ),
      }),
      sCol.accessor('vehicleType', { header: 'Type', cell: ({ getValue }) => <VehicleTypeLabel type={getValue()} /> }),
      sCol.accessor('usage', { header: 'Usage', cell: ({ getValue }) => PARKING_USAGE_LABELS[getValue()] }),
      sCol.display({
        id: 'state',
        header: 'State',
        cell: ({ row }) => {
          const view = slotView(row.original)
          const tone = view === 'AVAILABLE' ? 'success' : view === 'OCCUPIED' ? 'primary' : view === 'ALLOCATED' ? 'accent' : view === 'RESERVED' ? 'warning' : 'danger'
          return <Badge tone={tone} dot>{SLOT_VIEW_LABELS[view]}</Badge>
        },
      }),
      sCol.display({
        id: 'allocation',
        header: 'Allocated to',
        cell: ({ row }) => {
          const a = row.original.currentAllocation
          if (!a) return <span className="text-muted-foreground">Not allocated</span>
          return (
            <span className="text-sm">
              {a.flat?.label ?? ALLOCATION_TYPE_LABELS[a.allocationType]}
              <span className="block text-xs text-muted-foreground">{ALLOCATION_TYPE_LABELS[a.allocationType]}{a.vehicleNumber ? ` · ${a.vehicleNumber}` : ''}</span>
            </span>
          )
        },
      }),
      sCol.accessor('occupiedBy', { header: 'Vehicle inside', cell: ({ getValue }) => (getValue() ? <Plate number={getValue()} /> : <span className="text-muted-foreground">Vacant</span>) }),
      sCol.accessor('operationalStatus', {
        header: 'Operation',
        meta: { hideOnTablet: true },
        cell: ({ row }) => (
          <span className="text-sm">
            {OPERATIONAL_STATUS_LABELS[row.original.operationalStatus]}
            {row.original.outOfServiceReason && <span className="block max-w-48 truncate text-xs text-muted-foreground" title={row.original.outOfServiceReason}>{row.original.outOfServiceReason}</span>}
          </span>
        ),
      }),
    ],
    [onOpen, showArea],
  )
}

const VIEW_ICONS: Record<SlotView, typeof CarFront> = { AVAILABLE: CircleDot, ALLOCATED: KeyRound, OCCUPIED: CarFront, RESERVED: SquareParking, OUT_OF_SERVICE: Ban }

// ================================================================ area detail (layout)

export function ParkingAreaDetailPage() {
  const { id = '' } = useParams()
  const { can } = useAccess()
  const area = useParkingArea(id)
  const areas = useParkingAreas(true)
  const slots = useSlots({ areaId: id, size: 500 }, { refetchInterval: 30_000 })
  const toggle = useAreaToggle()
  const [mode, setMode] = useState<'layout' | 'list'>('layout')
  const [typeFilter, setTypeFilter] = useState<string | undefined>()
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [addingSlot, setAddingSlot] = useState(false)
  const [bulk, setBulk] = useState(false)
  const all = slots.data?.content
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (all ?? []).filter((s) => (!typeFilter || s.vehicleType === typeFilter) && (!q || s.number.toLowerCase().includes(q) || (s.occupiedBy ?? '').toLowerCase().includes(q.replace(/\s/g, '')) || (s.currentAllocation?.flat?.label ?? '').toLowerCase().includes(q)))
  }, [all, typeFilter, search])
  const columns = useSlotColumns((s) => setSelectedId(s.id), false)
  const selected = all?.find((s) => s.id === selectedId) ?? null
  const counts = useMemo(() => {
    const c = { total: all?.length ?? 0, available: 0, occupied: 0, allocated: 0, blocked: 0 }
    for (const s of all ?? []) {
      if (s.status === 'AVAILABLE') c.available++
      if (s.occupied) c.occupied++
      if (s.allocated) c.allocated++
      if (s.status === 'BLOCKED') c.blocked++
    }
    return c
  }, [all])

  if (area.isLoading) return <PageSkeleton />
  if (area.error || !area.data) return <ErrorState error={area.error} onRetry={() => area.refetch()} />
  const a = area.data
  const canManage = can('PARKING_INVENTORY_MANAGE')

  return (
    <>
      <PageHeader
        title={a.name}
        backTo="/society/parking/areas"
        backLabel="Parking areas"
        meta={<Badge tone={a.status === 'ACTIVE' ? 'success' : 'neutral'} dot>{a.status === 'ACTIVE' ? 'Active' : 'Inactive'}</Badge>}
        description={`${a.code}${a.level ? ` · Level ${a.level}` : ''} · ${PARKING_USAGE_LABELS[a.usage]} · ${a.vehicleTypes.map((t) => VEHICLE_TYPE_LABELS[t]).join(', ')}${a.notes ? ` — ${a.notes}` : ''}`}
        actions={
          canManage && (
            <>
              <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit area</Button>
              <Button variant="outline" onClick={() => toggle.open(a)}><Power /> {a.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</Button>
              <Button variant="outline" onClick={() => setBulk(true)} disabled={a.status !== 'ACTIVE'}><Rows3 /> Bulk create</Button>
              <Button onClick={() => setAddingSlot(true)} disabled={a.status !== 'ACTIVE'}><Plus /> Add slot</Button>
            </>
          )
        }
      />
      {a.status !== 'ACTIVE' && <InlineAlert tone="warning" className="mb-4">This area is inactive: its slots are shown as out of service and cannot be allocated.</InlineAlert>}

      <section aria-label="Area statistics" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-5">
        <StatCard label="Slots" value={counts.total} icon={SquareParking} loading={slots.isLoading} />
        <StatCard label="Available" value={counts.available} icon={CircleDot} tone="success" loading={slots.isLoading} />
        <StatCard label="Allocated" value={counts.allocated} icon={KeyRound} tone="accent" loading={slots.isLoading} />
        <StatCard label="Occupied now" value={counts.occupied} icon={CarFront} tone="primary" loading={slots.isLoading} hint={counts.total - counts.blocked ? `${Math.round((counts.occupied / (counts.total - counts.blocked)) * 100)}% of in-service slots` : undefined} />
        <StatCard label="Out of service" value={counts.blocked} icon={Ban} tone="danger" loading={slots.isLoading} />
      </section>

      <Card className="mt-6">
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <SearchInput value={search} onChange={setSearch} placeholder="Slot, flat or vehicle…" label="Search slots" />
            <FilterSelect label="Vehicle type" value={typeFilter} onChange={setTypeFilter} options={a.vehicleTypes.map((t) => ({ value: t, label: VEHICLE_TYPE_LABELS[t] }))} />
          </div>
          <Tabs value={mode} onValueChange={(v) => setMode(v as 'layout' | 'list')}>
            <TabsList>
              <TabsTrigger value="layout"><LayoutGrid className="size-4" /> Layout</TabsTrigger>
              <TabsTrigger value="list"><List className="size-4" /> List</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        {mode === 'layout' ? (
          <CardContent className="space-y-4">
            <SlotLegend slots={visible} />
            {slots.isLoading ? (
              <Skeleton className="h-64 w-full rounded-lg" />
            ) : slots.error ? (
              <ErrorState error={slots.error} onRetry={() => slots.refetch()} compact />
            ) : visible.length ? (
              <SlotGrid slots={visible} onSelect={(s) => setSelectedId(s.id)} selectedId={selectedId} />
            ) : (
              <EmptyState title={all?.length ? 'No matching slots' : 'No slots in this area yet'} filtered={!!all?.length} description={all?.length ? undefined : 'Add slots one by one or create a numbered range in bulk.'} />
            )}
            <p className="text-xs text-muted-foreground">
              Schematic layout in slot-number order — it does not show real positions (the backend stores no coordinates). Occupancy comes from guard entry/exit records. Refreshes every 30 s.
            </p>
            {slots.data && !slots.data.last && <InlineAlert tone="warning">This area has more than 500 slots; only the first 500 are shown.</InlineAlert>}
          </CardContent>
        ) : (
          <DataTable caption={`Slots of ${a.name}`} columns={columns} data={visible} getRowId={(s) => s.id} isLoading={slots.isLoading} isFetching={slots.isFetching} error={slots.error} onRetry={() => slots.refetch()} emptyTitle="No slots in this area yet" onRowClick={(s) => setSelectedId(s.id)} className="rounded-none border-0 shadow-none" />
        )}
      </Card>

      <SlotActionsLayer slot={selected} onClose={() => setSelectedId(null)} areas={areas.data ?? []} />
      <AreaFormDialog area={editing ? a : null} open={editing} onOpenChange={setEditing} />
      <SlotFormDialog areas={areas.data ?? []} defaultAreaId={a.id} open={addingSlot} onOpenChange={setAddingSlot} />
      <BulkSlotsDialog areas={areas.data ?? []} defaultAreaId={a.id} open={bulk} onOpenChange={setBulk} />
      {toggle.dialog}
    </>
  )
}

// ================================================================ all slots

const SLOT_VIEWS: { id: string; label: string; match?: (s: ParkingSlot) => boolean }[] = [
  { id: 'all', label: 'All slots' },
  { id: 'available', label: 'Available', match: (s) => s.status === 'AVAILABLE' },
  { id: 'allocated', label: 'Allocated', match: (s) => s.allocated },
  { id: 'occupied', label: 'Occupied', match: (s) => s.occupied },
  { id: 'reserved', label: 'Society reserved', match: (s) => s.usage === 'RESERVED' && !s.allocated },
  { id: 'blocked', label: 'Out of service', match: (s) => s.status === 'BLOCKED' },
]

export function ParkingSlotsPage() {
  const list = useListParams({ size: 50 })
  const areas = useParkingAreas(true)
  const [mode, setMode] = useState<'list' | 'layout'>('list')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const view = SLOT_VIEWS.find((v) => v.id === list.filters.view) ?? SLOT_VIEWS[0]
  const slots = useAllSlots(
    {
      areaId: list.filters.areaId,
      usage: list.filters.usage as ParkingUsage | undefined,
      vehicleType: list.filters.vehicleType as VehicleType | undefined,
      operationalStatus: list.filters.operationalStatus as SlotOperationalStatus | undefined,
      q: list.q || undefined,
    },
    { refetchInterval: 30_000 },
  )
  const all = slots.data?.slots
  const rows = useMemo(() => (all ?? []).filter((s) => !view.match || view.match(s)), [all, view])
  const pageRows = rows.slice(list.page * list.size, (list.page + 1) * list.size)
  const columns = useSlotColumns((s) => setSelectedId(s.id), true)
  const selected = all?.find((s) => s.id === selectedId) ?? null
  const serverFiltered = !!(list.q || list.filters.areaId || list.filters.usage || list.filters.vehicleType || list.filters.operationalStatus)

  return (
    <>
      <PageHeader title="Parking areas & slots" description="Every slot with its allocation and occupancy, refreshed every 30 seconds." />
      <InventoryTabs />
      <Tabs value={view.id} onValueChange={(v) => list.setFilter('view', v === 'all' ? undefined : v)}>
        <TabsList className="mb-4">
          {SLOT_VIEWS.map((v) => {
            const Icon = v.id === 'all' ? SquareParking : VIEW_ICONS[({ available: 'AVAILABLE', allocated: 'ALLOCATED', occupied: 'OCCUPIED', reserved: 'RESERVED', blocked: 'OUT_OF_SERVICE' } as Record<string, SlotView>)[v.id]]
            return (
              <TabsTrigger key={v.id} value={v.id}>
                <Icon className="size-4" /> {v.label}
                {all && <span className="tabular text-xs text-muted-foreground">{formatNumber(v.match ? all.filter(v.match).length : all.length)}</span>}
              </TabsTrigger>
            )
          })}
        </TabsList>
      </Tabs>
      <TableToolbar
        showReset={serverFiltered}
        onReset={() => list.setFilters({ q: undefined, areaId: undefined, usage: undefined, vehicleType: undefined, operationalStatus: undefined })}
        actions={
          <>
            <Tabs value={mode} onValueChange={(v) => setMode(v as 'list' | 'layout')}>
              <TabsList>
                <TabsTrigger value="list"><List className="size-4" /> List</TabsTrigger>
                <TabsTrigger value="layout"><LayoutGrid className="size-4" /> Layout</TabsTrigger>
              </TabsList>
            </Tabs>
            <ExportButton
              variant="outline"
              size="sm"
              disabled={!rows.length}
              onClick={() =>
                downloadCsv(`parking-slots-${view.id}`, rows, [
                  { header: 'Slot', value: (s) => s.number },
                  { header: 'Area', value: (s) => s.area.name },
                  { header: 'Vehicle type', value: (s) => s.vehicleType },
                  { header: 'Usage', value: (s) => s.usage },
                  { header: 'State', value: (s) => SLOT_VIEW_LABELS[slotView(s)] },
                  { header: 'Allocated', value: (s) => (s.allocated ? 'Yes' : 'No') },
                  { header: 'Allocated to', value: (s) => s.currentAllocation?.flat?.label },
                  { header: 'Occupied', value: (s) => (s.occupied ? 'Yes' : 'No') },
                  { header: 'Vehicle inside', value: (s) => s.occupiedBy },
                  { header: 'Operation', value: (s) => s.operationalStatus },
                  { header: 'Out of service reason', value: (s) => s.outOfServiceReason },
                ])
              }
            >
              <Download /> Export
            </ExportButton>
          </>
        }
      >
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Slot number…" label="Search slot number" />
        <FilterSelect label="Area" value={list.filters.areaId} onChange={(v) => list.setFilter('areaId', v)} options={(areas.data ?? []).map((a) => ({ value: a.id, label: a.name }))} />
        <FilterSelect label="Usage" value={list.filters.usage} onChange={(v) => list.setFilter('usage', v)} options={optionsFrom(PARKING_USAGE_LABELS)} />
        <FilterSelect label="Vehicle" value={list.filters.vehicleType} onChange={(v) => list.setFilter('vehicleType', v)} options={optionsFrom(VEHICLE_TYPE_LABELS)} />
        <FilterSelect label="Operation" value={list.filters.operationalStatus} onChange={(v) => list.setFilter('operationalStatus', v)} options={optionsFrom(OPERATIONAL_STATUS_LABELS)} />
      </TableToolbar>
      {slots.data && !slots.data.complete && (
        <InlineAlert tone="warning" className="mb-4" title="Not every slot is shown">
          The society has {formatNumber(slots.data.total)} slots matching these filters; {formatNumber(slots.data.slots.length)} were loaded. Narrow the filters (e.g. by area). A server-side status filter is missing (MISSING_PARKING_BACKEND_APIS MP-3).
        </InlineAlert>
      )}
      {mode === 'list' ? (
        <DataTable
          caption="Parking slots"
          columns={columns}
          data={slots.isLoading ? undefined : pageRows}
          getRowId={(s) => s.id}
          isLoading={slots.isLoading}
          isFetching={slots.isFetching}
          error={slots.error}
          onRetry={() => slots.refetch()}
          filtered={serverFiltered || view.id !== 'all'}
          emptyTitle="No parking slots yet"
          emptyDescription="Create an area and its slots first."
          onRowClick={(s) => setSelectedId(s.id)}
          renderCard={(s) => (
            <div className="flex items-center justify-between gap-2">
              <span>
                <span className="font-semibold text-heading">{s.number}</span>
                <span className="block text-xs text-muted-foreground">{s.area.name} · {VEHICLE_TYPE_LABELS[s.vehicleType]} · {PARKING_USAGE_LABELS[s.usage]}</span>
              </span>
              <Badge dot tone={slotView(s) === 'AVAILABLE' ? 'success' : slotView(s) === 'OCCUPIED' ? 'primary' : slotView(s) === 'ALLOCATED' ? 'accent' : slotView(s) === 'RESERVED' ? 'warning' : 'danger'}>{SLOT_VIEW_LABELS[slotView(s)]}</Badge>
            </div>
          )}
          pagination={{ page: list.page, size: list.size, totalElements: rows.length, totalPages: Math.ceil(rows.length / list.size), onPageChange: list.setPage, onSizeChange: list.setSize }}
        />
      ) : (
        <Card>
          <CardContent className="space-y-4">
            <SlotLegend slots={rows} />
            {slots.isLoading ? <Skeleton className="h-64 w-full rounded-lg" /> : rows.length ? <SlotGrid slots={rows} onSelect={(s) => setSelectedId(s.id)} selectedId={selectedId} /> : <EmptyState title="No matching slots" filtered />}
            <p className="text-xs text-muted-foreground">Schematic grid in slot-number order; open an area for its own layout.</p>
          </CardContent>
        </Card>
      )}
      <SlotActionsLayer slot={selected} onClose={() => setSelectedId(null)} areas={areas.data ?? []} />
    </>
  )
}
