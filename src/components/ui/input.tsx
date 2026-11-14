import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/utils/cn'

const fieldBase =
  'w-full min-w-0 rounded-md border border-input bg-surface px-3 text-sm text-heading shadow-xs transition-colors placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger aria-invalid:ring-danger/20'

interface InputProps extends ComponentProps<'input'> {
  /** Fixed text or icon shown inside the field on the left (e.g. "+91"). Pad the input via className. */
  startAdornment?: ReactNode
}

/** Props (id, aria-*) always land on the <input>, so labels from FormField stay connected. */
export function Input({ className, type = 'text', startAdornment, ...props }: InputProps) {
  const input = <input type={type} className={cn(fieldBase, 'h-9 py-1', className)} {...props} />
  if (!startAdornment) return input
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center gap-1.5 border-r border-border pl-3 pr-2.5 text-sm text-muted-foreground" aria-hidden>
        {startAdornment}
      </span>
      {input}
    </div>
  )
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(fieldBase, 'min-h-24 py-2 leading-relaxed', className)} {...props} />
}

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

interface SelectProps extends Omit<ComponentProps<'select'>, 'children'> {
  options: SelectOption[]
  placeholder?: string
}

/** Native select: accessible, keyboard friendly and good on phones. */
export function Select({ className, options, placeholder, ...props }: SelectProps) {
  return (
    <select
      className={cn(
        fieldBase,
        'h-9 cursor-pointer appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20width%3D%2216%22%20height%3D%2216%22%20fill%3D%22none%22%20stroke%3D%22%2364748b%22%20stroke-width%3D%222%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22/%3E%3C/svg%3E")] bg-[length:16px] bg-[right_0.6rem_center] bg-no-repeat pr-8',
        className,
      )}
      {...props}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function Label({ className, ...props }: ComponentProps<'label'>) {
  return <label className={cn('text-sm font-medium text-heading', className)} {...props} />
}
