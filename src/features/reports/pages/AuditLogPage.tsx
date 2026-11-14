import { PageHeader } from '@/components/layout/PageHeader'
import { AuditLogTable } from '../components/AuditLogTable'

export function AuditLogPage() {
  return (
    <>
      <PageHeader title="Audit log" description="Administrative changes in this society, recorded by the backend. Entries cannot be edited." />
      <AuditLogTable />
    </>
  )
}
