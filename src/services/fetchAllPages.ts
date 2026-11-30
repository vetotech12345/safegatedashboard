import type { Page } from '@/types/api'

/**
 * Loads every page of a paginated list (Spring `Page`), up to `maxPages`. For views the backend cannot serve in one
 * query (combined lists, browser-side filters, exports of a whole filtered set). `complete` is false when the cap
 * was hit before the last page.
 */
export async function fetchAllPages<T>(
  fetchPage: (page: number, size: number) => Promise<Page<T>>,
  { pageSize = 100, maxPages = 10 }: { pageSize?: number; maxPages?: number } = {},
): Promise<{ items: T[]; total: number; complete: boolean }> {
  const items: T[] = []
  let total = 0
  for (let page = 0; page < maxPages; page++) {
    const result = await fetchPage(page, pageSize)
    items.push(...result.content)
    total = result.totalElements
    if (result.last || result.content.length === 0) return { items, total, complete: true }
  }
  return { items, total, complete: items.length >= total }
}
