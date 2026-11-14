import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input, Select, type SelectOption } from '@/components/ui/input'
import { cn } from '@/utils/cn'

/** Debounced search box bound to the `q` list param. */
export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  className,
  label = 'Search',
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  label?: string
}) {
  const [text, setText] = useState(value)
  // Follow outside changes (e.g. "Clear filters") without an effect.
  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    setText(value)
  }
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const handleChange = (next: string) => {
    setText(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      if (next.trim() !== value) onChange(next.trim())
    }, 350)
  }

  return (
    <div className={cn('relative w-full sm:w-72', className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        className="pl-8"
      />
    </div>
  )
}

export function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel = 'All',
  className,
}: {
  label: string
  value: string | undefined
  onChange: (value: string | undefined) => void
  options: SelectOption[]
  allLabel?: string
  className?: string
}) {
  return (
    <Select
      aria-label={label}
      title={label}
      className={cn('w-full sm:w-44', className)}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || undefined)}
      options={options}
      placeholder={`${label}: ${allLabel}`}
    />
  )
}

export function TableToolbar({
  children,
  actions,
  onReset,
  showReset,
}: {
  children: ReactNode
  actions?: ReactNode
  onReset?: () => void
  showReset?: boolean
}) {
  return (
    <div className="no-print mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
        {children}
        {showReset && onReset && (
          <Button variant="ghost" size="sm" onClick={onReset}>
            <X /> Clear
          </Button>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
