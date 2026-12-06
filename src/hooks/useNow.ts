import { useEffect, useState } from 'react'

/** Current time (epoch ms), refreshed every `intervalMs`. Keeps render pure for live timers. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}
