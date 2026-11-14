import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { toast } from 'sonner'
import { toApiError } from '@/services/apiError'

/**
 * Shows backend validation errors under the matching form fields (the backend returns
 * `errors: [{ field, message }]`). Anything that does not map to a field becomes a toast.
 * Returns true when at least one field error was applied.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
  fieldAliases: Record<string, string> = {},
): boolean {
  const apiError = toApiError(error)
  let applied = false
  for (const [field, message] of Object.entries(apiError.fieldErrors)) {
    const target = fieldAliases[field] ?? field
    if (fields.includes(target)) {
      setError(target as Path<T>, { type: 'server', message })
      applied = true
    }
  }
  if (!applied) toast.error(apiError.message)
  return applied
}
