import { useState } from 'react'
import type { EmergencyAlert } from './types'

/**
 * Alerts that appeared after the monitor first loaded (ids it has not seen before). The first list is the baseline,
 * so opening the page does not announce alerts that were already open. Worked out during render when the list
 * changes; React Query keeps the same array when a refetch returns identical data, so polling alone triggers nothing.
 */
export function useAlertArrivals(alerts: EmergencyAlert[] | undefined) {
  const [seen, setSeen] = useState<ReadonlySet<string> | null>(() => (alerts ? new Set(alerts.map((a) => a.id)) : null))
  const [arrived, setArrived] = useState<EmergencyAlert[]>([])
  /** Increases on every arrival; effects key on it (e.g. to play the alarm once per arrival). */
  const [arrivals, setArrivals] = useState(0)
  const [lastList, setLastList] = useState(alerts)

  if (alerts !== lastList) {
    setLastList(alerts)
    if (alerts) {
      const ids = alerts.map((a) => a.id)
      if (seen === null) {
        setSeen(new Set(ids))
      } else {
        const fresh = alerts.filter((a) => !seen.has(a.id))
        if (fresh.length) {
          setArrived((prev) => [...fresh, ...prev])
          setArrivals((n) => n + 1)
        }
        setSeen(new Set([...seen, ...ids]))
      }
    }
  }

  // Only alerts that are still open stay in the banner.
  const openIds = new Set((alerts ?? []).map((a) => a.id))
  return {
    arrived: arrived.filter((a) => openIds.has(a.id)),
    arrivals,
    dismiss: () => setArrived([]),
  }
}
