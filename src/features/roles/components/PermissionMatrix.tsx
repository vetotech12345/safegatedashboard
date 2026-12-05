import { Check, Minus } from 'lucide-react'
import { useMemo } from 'react'
import { Checkbox } from '@/components/ui/switch'
import { PERMISSION_ACTION_LABELS, labelOf } from '@/types/labels'
import type { PermissionCatalog, PermissionItem, PermissionModule, PermissionScope } from '../types'
import { inCatalogOrder } from '../utils'

const DEFAULT_SCOPES: readonly PermissionScope[] = ['SOCIETY']

/**
 * The permission matrix: one row per module, one column per action (View, Edit, Assign, Manage, …), built from
 * GET /permissions so new modules and actions appear without a dashboard change.
 *
 * Editing rules (the backend enforces the same):
 * - cells outside `grantable` (permissions the editor does not hold) are disabled: nobody grants more than they have;
 * - choosing an action also chooses the module's View, and removing View removes the module's other actions,
 *   because the other actions are of no use without seeing the records.
 */
export function PermissionMatrix({
  catalog,
  selected,
  onChange,
  grantable,
  scopes = DEFAULT_SCOPES,
  onlySelected = false,
  notes,
  caption,
}: {
  catalog: PermissionCatalog
  selected: readonly string[]
  /** Omit for a read-only matrix. */
  onChange?: (next: string[]) => void
  /** Codes the editor may give or take away. Omit to allow every cell. */
  grantable?: ReadonlySet<string>
  /** Permission scopes shown. Staff roles hold SOCIETY permissions only. */
  scopes?: readonly PermissionScope[]
  /** Hide modules without a selected permission (read-only summaries). */
  onlySelected?: boolean
  /** Extra text per permission code, e.g. which roles give it. */
  notes?: Record<string, string>
  caption: string
}) {
  const chosen = useMemo(() => new Set(selected), [selected])
  const editable = !!onChange

  const groups = useMemo(
    () =>
      catalog.groups
        .map((g) => ({
          ...g,
          modules: g.modules
            .map((m) => ({ ...m, permissions: m.permissions.filter((p) => scopes.includes(p.scope)) }))
            .filter((m) => m.permissions.length > 0 && (!onlySelected || m.permissions.some((p) => chosen.has(p.code)))),
        }))
        .filter((g) => g.modules.length > 0),
    [catalog, scopes, onlySelected, chosen],
  )
  const actions = useMemo(() => {
    const used = new Set(groups.flatMap((g) => g.modules.flatMap((m) => m.permissions.map((p) => p.action))))
    return [...catalog.actions.filter((a) => used.has(a)), ...[...used].filter((a) => !catalog.actions.includes(a))]
  }, [catalog.actions, groups])

  const canToggle = (code: string) => editable && (!grantable || grantable.has(code))

  const apply = (add: string[], remove: string[]) => {
    const next = new Set(chosen)
    remove.filter(canToggle).forEach((c) => next.delete(c))
    add.filter(canToggle).forEach((c) => next.add(c))
    onChange?.(inCatalogOrder(catalog, next))
  }

  const toggle = (module: PermissionModule, permission: PermissionItem, on: boolean) => {
    const view = module.permissions.find((p) => p.action === 'VIEW')
    if (on) apply(view ? [permission.code, view.code] : [permission.code], [])
    else if (view?.code === permission.code) apply([], module.permissions.map((p) => p.code))
    else apply([], [permission.code])
  }

  const toggleAll = (codes: string[]) => {
    const toggleable = codes.filter(canToggle)
    const allOn = toggleable.every((c) => chosen.has(c))
    if (allOn) apply([], toggleable)
    else apply(toggleable, [])
  }

  const total = groups.reduce((n, g) => n + g.modules.reduce((k, m) => k + m.permissions.length, 0), 0)
  const count = groups.reduce((n, g) => n + g.modules.reduce((k, m) => k + m.permissions.filter((p) => chosen.has(p.code)).length, 0), 0)

  if (groups.length === 0) {
    return <p className="px-1 py-6 text-center text-sm text-muted-foreground">No permissions.</p>
  }

  return (
    <div className="scrollbar-thin overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[560px] text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border bg-surface-muted/60 text-left">
            <th scope="col" className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Module
              {editable && (
                <span className="ml-2 font-normal normal-case tracking-normal" aria-live="polite">
                  {count} of {total} selected
                </span>
              )}
            </th>
            {actions.map((a) => (
              <th key={a} scope="col" className="w-20 px-2 py-2 text-center text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {labelOf(PERMISSION_ACTION_LABELS, a)}
              </th>
            ))}
            {editable && (
              <th scope="col" className="w-16 px-2 py-2 text-center text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                All
              </th>
            )}
          </tr>
        </thead>
        {groups.map((g) => {
          const groupCodes = g.modules.flatMap((m) => m.permissions.map((p) => p.code))
          return (
            <tbody key={g.code} className="divide-y divide-border border-b border-border last:border-b-0">
              <tr className="bg-surface-muted/30">
                <th colSpan={actions.length + 1} scope="colgroup" className="px-4 py-1.5 text-left text-xs font-semibold text-heading">
                  {g.name}
                </th>
                {editable && (
                  <td className="px-2 py-1.5 text-center">
                    <AllBox label={`All of ${g.name}`} codes={groupCodes} chosen={chosen} canToggle={canToggle} onToggle={() => toggleAll(groupCodes)} />
                  </td>
                )}
              </tr>
              {g.modules.map((m) => {
                const codes = m.permissions.map((p) => p.code)
                return (
                  <tr key={m.code}>
                    <th scope="row" className="px-4 py-2 text-left font-normal text-foreground">{m.name}</th>
                    {actions.map((a) => {
                      const items = m.permissions.filter((p) => p.action === a)
                      return (
                        <td key={a} className="px-2 py-2 text-center">
                          {items.length === 0 ? (
                            <span className="text-muted-foreground/30" aria-hidden="true">·</span>
                          ) : (
                            <span className="inline-flex flex-col items-center gap-1">
                              {items.map((p) => {
                                // App modules hold many "Use" abilities in one cell: name each by what it allows.
                                const label = `${m.name}: ${items.length > 1 ? p.description : labelOf(PERMISSION_ACTION_LABELS, p.action)}`
                                const note = notes?.[p.code]
                                const title = [p.description, note].filter(Boolean).join(' — ')
                                if (!editable) {
                                  return chosen.has(p.code) ? (
                                    <span key={p.code} title={title} role="img" aria-label={`${label}: granted${note ? ` (${note})` : ''}`} className="inline-flex">
                                      <Check className="size-4 text-success" aria-hidden="true" />
                                    </span>
                                  ) : (
                                    <span key={p.code} title={p.description} role="img" aria-label={`${label}: not granted`} className="inline-flex">
                                      <Minus className="size-4 text-muted-foreground/40" aria-hidden="true" />
                                    </span>
                                  )
                                }
                                const allowed = canToggle(p.code)
                                return (
                                  <span key={p.code} title={allowed ? title : `${title} — you don't have this permission, so you can't give it`} className="inline-flex">
                                    <Checkbox
                                      checked={chosen.has(p.code)}
                                      disabled={!allowed}
                                      aria-label={label}
                                      onCheckedChange={(c) => toggle(m, p, c === true)}
                                    />
                                  </span>
                                )
                              })}
                            </span>
                          )}
                        </td>
                      )
                    })}
                    {editable && (
                      <td className="px-2 py-2 text-center">
                        <AllBox label={`All of ${m.name}`} codes={codes} chosen={chosen} canToggle={canToggle} onToggle={() => toggleAll(codes)} />
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          )
        })}
      </table>
    </div>
  )
}

function AllBox({ label, codes, chosen, canToggle, onToggle }: {
  label: string
  codes: string[]
  chosen: ReadonlySet<string>
  canToggle: (code: string) => boolean
  onToggle: () => void
}) {
  const on = codes.filter((c) => chosen.has(c)).length
  const state = on === 0 ? false : on === codes.length ? true : 'indeterminate'
  return <Checkbox checked={state} disabled={!codes.some(canToggle)} aria-label={label} onCheckedChange={onToggle} />
}
