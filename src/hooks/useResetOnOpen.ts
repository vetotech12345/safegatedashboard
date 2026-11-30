import { useState } from 'react'

/**
 * Local state that goes back to `initial` whenever a dialog opens, or when one of `resetKeys` changes while it is open.
 *
 * Same trigger as `useEffect(() => { if (open) setValue(initial) }, [open, ...resetKeys])`, but the value is adjusted
 * during render (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes),
 * so the dialog never renders once with stale state and then again.
 */
export function useResetOnOpen<T>(open: boolean, initial: T, resetKeys: readonly unknown[] = []) {
  const [value, setValue] = useState(initial)
  const keys = [open, ...resetKeys]
  const [prevKeys, setPrevKeys] = useState(keys)
  if (keys.length !== prevKeys.length || keys.some((k, i) => !Object.is(k, prevKeys[i]))) {
    setPrevKeys(keys)
    if (open) setValue(initial)
  }
  return [value, setValue] as const
}
