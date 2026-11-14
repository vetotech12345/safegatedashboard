import { useState } from 'react'
import { toLocalDateString } from '@/utils/format'

/** Today's local date (YYYY-MM-DD), captured once per mounted component. */
export function useToday(): string {
  const [today] = useState(() => toLocalDateString(new Date()))
  return today
}
