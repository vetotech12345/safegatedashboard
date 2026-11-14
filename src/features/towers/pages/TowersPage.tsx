import { Building, Layers, MoreHorizontal, Pencil, Plus, Rows3, SquareStack } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { EmptyState, ErrorState } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { useFlats } from '@/features/flats/hooks'
import { formatNumber } from '@/utils/format'
import { BulkFlatsDialog, TowerFormDialog, WingFormDialog } from '../components/TowerDialogs'
import { useTowers } from '../hooks'
import type { Tower } from '../types'

function TowerCard({ tower, onEdit, onAddWing, onBulk }: { tower: Tower; onEdit: () => void; onAddWing: () => void; onBulk: () => void }) {
  const flats = useFlats({ towerId: tower.id, size: 1 })
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-base font-semibold text-primary">{tower.code}</span>
          <div>
            <h3 className="font-semibold text-heading">{tower.name}</h3>
            <p className="text-xs text-muted-foreground">{tower.floorCount != null ? `${tower.floorCount} floors` : 'Floors not set'}</p>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${tower.name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={onEdit}><Pencil /> Edit tower</DropdownMenuItem>
            <DropdownMenuItem onSelect={onAddWing}><Layers /> Add wing</DropdownMenuItem>
            <DropdownMenuItem onSelect={onBulk}><SquareStack /> Bulk create flats</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg bg-surface-muted px-3 py-2">
          <dt className="text-xs text-muted-foreground">Flats</dt>
          <dd className="text-lg font-semibold text-heading">{flats.isLoading ? <Skeleton className="mt-1 h-5 w-10" /> : formatNumber(flats.data?.totalElements)}</dd>
        </div>
        <div className="rounded-lg bg-surface-muted px-3 py-2">
          <dt className="text-xs text-muted-foreground">Status</dt>
          <dd className="mt-1"><StatusBadge status={tower.status} /></dd>
        </div>
      </dl>
      <div className="mt-4">
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Wings</p>
        <div className="flex flex-wrap gap-1.5">
          {tower.wings.length ? tower.wings.map((w) => <Badge key={w.id}>{w.name}</Badge>) : <span className="text-xs text-muted-foreground">No wings — flats belong to the tower directly</span>}
        </div>
      </div>
      <div className="mt-auto pt-5">
        <Button variant="outline" size="sm" className="w-full" asChild>
          <Link to={`/society/flats?towerId=${tower.id}`}>
            <Rows3 /> View flats
          </Link>
        </Button>
      </div>
    </Card>
  )
}

export function TowersPage() {
  const towers = useTowers()
  const [editing, setEditing] = useState<Tower | null>(null)
  const [towerOpen, setTowerOpen] = useState(false)
  const [wingTower, setWingTower] = useState<Tower | null>(null)
  const [bulkTowerId, setBulkTowerId] = useState<string | undefined>()
  const [bulkOpen, setBulkOpen] = useState(false)
  const list = towers.data ?? []

  return (
    <>
      <PageHeader
        title="Towers & Flats"
        description="Society structure: towers, optional wings, floors and flats."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/society/flats"><Rows3 /> All flats</Link>
            </Button>
            <Button variant="outline" onClick={() => { setBulkTowerId(undefined); setBulkOpen(true) }} disabled={!list.length}>
              <SquareStack /> Bulk create flats
            </Button>
            <Button onClick={() => { setEditing(null); setTowerOpen(true) }}>
              <Plus /> Add tower
            </Button>
          </>
        }
      />

      {towers.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}
        </div>
      ) : towers.error ? (
        <Card><ErrorState error={towers.error} onRetry={() => towers.refetch()} /></Card>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Building className="size-5" />}
            title="No towers yet"
            description="Add the society's towers (or blocks) first, then create their flats in one go."
            action={<Button onClick={() => { setEditing(null); setTowerOpen(true) }}><Plus /> Add tower</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((t) => (
            <TowerCard
              key={t.id}
              tower={t}
              onEdit={() => { setEditing(t); setTowerOpen(true) }}
              onAddWing={() => setWingTower(t)}
              onBulk={() => { setBulkTowerId(t.id); setBulkOpen(true) }}
            />
          ))}
        </div>
      )}

      <TowerFormDialog tower={editing} open={towerOpen} onOpenChange={setTowerOpen} />
      <WingFormDialog tower={wingTower} open={!!wingTower} onOpenChange={(o) => !o && setWingTower(null)} />
      <BulkFlatsDialog towers={list} initialTowerId={bulkTowerId} open={bulkOpen} onOpenChange={setBulkOpen} />
    </>
  )
}
