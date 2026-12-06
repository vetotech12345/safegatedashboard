import { cn } from '@/utils/cn'

/** Original MyGateApp mark (a house with a gate), not derived from any third-party brand. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden className={cn('size-8', className)}>
      <rect width="32" height="32" rx="8" fill="#B91C1C" />
      <path d="M9 24V13.5L16 8l7 5.5V24" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13 24v-6h6v6" stroke="#FCA5A5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function Logo({ size = 'md', inverted, collapsed }: { size?: 'md' | 'lg'; inverted?: boolean; collapsed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className={size === 'lg' ? 'size-10' : 'size-8'} />
      {!collapsed && (
        <span className="leading-tight">
          <span className={cn('block font-semibold tracking-tight', size === 'lg' ? 'text-lg' : 'text-[15px]', inverted ? 'text-white' : 'text-heading')}>
            MyGateApp
          </span>
          <span className={cn('block text-[11px] font-medium uppercase tracking-wider', inverted ? 'text-sidebar-muted' : 'text-muted-foreground')}>
            Admin
          </span>
        </span>
      )}
    </span>
  )
}
