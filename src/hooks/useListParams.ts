import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

const RESERVED = new Set(['page', 'size', 'sort', 'q'])

export interface ListParams {
  /** 0-based page for the API. The URL shows 1-based `page`. */
  page: number
  size: number
  sort: string | undefined
  q: string
  filters: Record<string, string>
  setPage: (page: number) => void
  setSize: (size: number) => void
  setSort: (sort: string | undefined) => void
  setQ: (q: string) => void
  setFilter: (key: string, value: string | undefined) => void
  /** Several filters in one URL update (separate setFilter calls would overwrite each other). */
  setFilters: (values: Record<string, string | undefined>) => void
  resetFilters: () => void
  hasActiveFilters: boolean
}

/**
 * List state (pagination, sort, search, filters) kept in the URL so it survives reloads,
 * can be shared, and works with the back button. Changing a filter resets to page 1.
 */
export function useListParams(defaults: { size?: number; sort?: string } = {}): ListParams {
  const [params, setParams] = useSearchParams()
  const defaultSize = defaults.size ?? 20

  const update = useCallback(
    (mutate: (next: URLSearchParams) => void) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          mutate(next)
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )

  const page = Math.max(0, (Number(params.get('page')) || 1) - 1)
  const size = Number(params.get('size')) || defaultSize
  const sort = params.get('sort') ?? defaults.sort
  const q = params.get('q') ?? ''

  const filters = useMemo(() => {
    const out: Record<string, string> = {}
    params.forEach((value, key) => {
      if (!RESERVED.has(key) && value) out[key] = value
    })
    return out
  }, [params])

  return {
    page,
    size,
    sort,
    q,
    filters,
    hasActiveFilters: q !== '' || Object.keys(filters).length > 0,
    setPage: (p) =>
      update((next) => {
        if (p <= 0) next.delete('page')
        else next.set('page', String(p + 1))
      }),
    setSize: (s) =>
      update((next) => {
        next.set('size', String(s))
        next.delete('page')
      }),
    setSort: (s) =>
      update((next) => {
        if (s) next.set('sort', s)
        else next.delete('sort')
        next.delete('page')
      }),
    setQ: (value) =>
      update((next) => {
        if (value) next.set('q', value)
        else next.delete('q')
        next.delete('page')
      }),
    setFilter: (key, value) =>
      update((next) => {
        if (value) next.set(key, value)
        else next.delete(key)
        next.delete('page')
      }),
    setFilters: (values) =>
      update((next) => {
        for (const [key, value] of Object.entries(values)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        next.delete('page')
      }),
    resetFilters: () =>
      update((next) => {
        for (const key of [...next.keys()]) if (key !== 'size' && key !== 'sort') next.delete(key)
      }),
  }
}
