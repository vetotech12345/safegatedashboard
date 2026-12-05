import { FlaskConical } from 'lucide-react'

/**
 * MOCK MODE ONLY. Fictional demo numbers. The first two match the backend `dev` profile seed;
 * the others exist only in the in-browser mock. All use the code 123456.
 */
const accounts = [
  { mobile: '9876500000', label: 'Super admin', detail: 'Platform administrator' },
  { mobile: '9876500100', label: 'Society admin', detail: 'Greenwood Residency' },
  { mobile: '9876500101', label: 'Society admin (2 societies)', detail: 'Greenwood + Lakeview · mock only' },
  { mobile: '9876500200', label: 'Society admin', detail: 'Lakeview Towers · mock only' },
  { mobile: '9876500110', label: 'Treasurer', detail: 'Greenwood · staff role with limited access · mock only' },
  { mobile: '9876543210', label: 'Resident', detail: 'Blocked: shows the mobile-app message' },
]

export function DemoAccounts({ onPick }: { onPick: (mobile: string) => void }) {
  return (
    <section className="mt-8 rounded-xl border border-dashed border-warning/50 bg-warning-soft/50 p-4" aria-label="Demo accounts">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-warning">
        <FlaskConical className="size-3.5" /> Demo accounts · code 123456
      </p>
      <ul className="mt-3 space-y-1">
        {accounts.map((a) => (
          <li key={a.mobile}>
            <button
              type="button"
              onClick={() => onPick(a.mobile)}
              className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>
                <span className="font-medium text-heading">{a.label}</span>
                <span className="block text-xs text-muted-foreground">{a.detail}</span>
              </span>
              <span className="tabular shrink-0 text-xs text-muted-foreground">{a.mobile}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
