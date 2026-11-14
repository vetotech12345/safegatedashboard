import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react'
import { Label } from '@/components/ui/input'
import { cn } from '@/utils/cn'

export interface FieldControlProps {
  id: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
  'aria-required'?: boolean
}

/**
 * Label + control + hint + error, wired for accessibility: the control gets an id,
 * aria-invalid and aria-describedby automatically.
 *
 * Pass the control directly when it renders the focusable element itself (Input, Select,
 * Textarea). For controls rendered by something else (a react-hook-form Controller), pass a
 * function and spread its props onto the focusable element.
 */
export function FormField({
  label,
  error,
  hint,
  required,
  optional,
  className,
  children,
}: {
  label: string
  error?: string
  hint?: ReactNode
  required?: boolean
  optional?: boolean
  className?: string
  children: ReactElement<Record<string, unknown>> | ((control: FieldControlProps) => ReactNode)
}) {
  const generated = useId()
  const ownId = typeof children !== 'function' && isValidElement(children) ? (children.props.id as string | undefined) : undefined
  const id = ownId ?? generated
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const controlProps: FieldControlProps = {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': [errorId, hintId].filter(Boolean).join(' ') || undefined,
    'aria-required': required || undefined,
  }
  const control =
    typeof children === 'function' ? children(controlProps) : isValidElement(children) ? cloneElement(children, { ...controlProps }) : children

  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {required && <span className="ml-0.5 text-danger" aria-hidden>*</span>}
        {optional && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}
      </Label>
      {control}
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
