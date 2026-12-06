import { Building2, ClipboardCheck, ShieldCheck, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { Logo } from '@/components/layout/Logo'
import { MockModeBadge } from '@/components/layout/MockModeBadge'

const YEAR = new Date().getFullYear()

const points = [
  { icon: Building2, text: 'Manage societies, towers and flats in one place' },
  { icon: Users, text: 'Approve residents and assign security staff' },
  { icon: ShieldCheck, text: 'Follow every visitor from the gate to the flat' },
  { icon: ClipboardCheck, text: 'Resolve complaints and publish notices' },
]

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden overflow-hidden bg-sidebar p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        <img
          src="/media/city-dusk.webp"
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full object-cover opacity-45"
        />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-sidebar via-sidebar/80 to-sidebar/40" />
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-primary/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-red-500/20 blur-3xl" />
        <div className="relative">
          <Logo inverted />
        </div>
        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-white">
            Society administration, simplified.
          </h2>
          <p className="mt-3 text-sidebar-muted">
            The control room for your residential communities — connected to the same backend as the resident and guard
            mobile app.
          </p>
          <ul className="mt-8 space-y-4">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-sidebar-foreground">
                <span className="flex size-9 items-center justify-center rounded-full bg-primary text-white shadow-md shadow-primary/30">
                  <Icon className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <div
          aria-hidden
          className="absolute right-10 top-24 hidden w-64 rotate-2 rounded-2xl border border-white/10 bg-white/10 p-4 shadow-2xl shadow-black/40 backdrop-blur-md xl:block"
        >
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-white/70">
            <span>Gate 1 · Live</span>
            <span className="flex items-center gap-1.5"><span className="size-1.5 animate-pulse rounded-full bg-red-400" />Now</span>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">RK</span>
            <div className="min-w-0 text-sm">
              <p className="font-medium text-white">Rohit Kapoor · Guest</p>
              <p className="text-xs text-white/60">Visiting A-1204</p>
            </div>
          </div>
          <p className="mt-3 inline-flex rounded-full bg-green-500/20 px-2.5 py-1 text-xs font-medium text-green-300">Approved by resident</p>
        </div>
        <p className="relative text-xs text-sidebar-muted">© {YEAR} MyGateApp</p>
      </aside>
      <main className="flex flex-col bg-background items-center justify-center px-4 py-10 sm:px-8">
        <div className="mb-8 lg:hidden">
          <Logo />
        </div>
        <div className="w-full max-w-sm">{children}</div>
        <div className="mt-8">
          <MockModeBadge />
        </div>
      </main>
    </div>
  )
}
