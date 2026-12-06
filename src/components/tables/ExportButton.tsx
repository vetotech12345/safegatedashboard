import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/utils/cn'
import { useAccess } from '@/hooks/useAccess'

/**
 * Red outlined button (the theme's Export style) that downloads a CSV file, shown to roles holding REPORT_EXPORT (and to super admins on platform pages).
 * A UI rule only: the file is built in the browser from data the role can already read, so on the backend the
 * module's view permission is what guards the data.
 */
export function ExportButton({ className, ...props }: ComponentProps<typeof Button>) {
  const { can, societyId, isSuperAdmin } = useAccess()
  const allowed = societyId ? can('REPORT_EXPORT') : isSuperAdmin
  return allowed ? (
    <Button
      {...props}
      variant="outline"
      className={cn('border-primary bg-surface text-primary hover:bg-primary-soft hover:text-primary', className)}
    />
  ) : null
}
