import { Logo } from '@/components/layout/Logo'

export function AuthLoadingScreen({ label = 'Restoring your session…' }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-background" role="status" aria-live="polite">
      <Logo size="lg" />
      <div className="h-1 w-40 overflow-hidden rounded-full bg-surface-muted">
        <div className="h-full w-1/2 animate-[slide-in-right_1s_ease-in-out_infinite_alternate] rounded-full bg-primary" />
      </div>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  )
}
