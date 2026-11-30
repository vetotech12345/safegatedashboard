import { PageHeader } from '@/components/layout/PageHeader'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useListParams } from '@/hooks/useListParams'
import { GatePassTable, KidPassTable } from '../components/PassTables'

const TABS = [
  { id: 'gate', label: 'Gate passes' },
  { id: 'kids', label: 'Kid exit passes' },
] as const

/** Read-only logs of gate passes and kid exit passes (residents create them, guards act on them at the gate). */
export function PassesPage() {
  const list = useListParams()
  const tab = list.filters.tab === 'kids' ? 'kids' : 'gate'
  return (
    <>
      <PageHeader
        title="Gate & kid passes"
        description="Residents create these passes in the app and guards check them at the gate. This log is read-only."
      />
      <Tabs
        value={tab}
        // Status and type values differ between the two logs; dates, flat and search carry over.
        onValueChange={(v) => list.setFilters({ tab: v === 'gate' ? undefined : v, status: undefined, type: undefined })}
      >
        <TabsList className="mb-4">
          {TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {tab === 'gate' ? <GatePassTable list={list} /> : <KidPassTable list={list} />}
    </>
  )
}
