import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { useAccess } from '@/hooks/useAccess'

/**
 * A button that downloads a CSV file, shown to roles holding REPORT_EXPORT (and to super admins on platform pages).
 * A UI rule only: the file is built in the browser from data the role can already read, so on the backend the
 * module's view permission is what guards the data.
 */
export function ExportButton(props: ComponentProps<typeof Button>) {
  const { can, societyId, isSuperAdmin } = useAccess()
  const allowed = societyId ? can('REPORT_EXPORT') : isSuperAdmin
  return allowed ? <Button {...props} /> : null
}
