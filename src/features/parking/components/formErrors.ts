import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { toApiError, type ApiError } from '@/services/apiError'

/**
 * Puts backend field errors (`errors[].field`) under the matching inputs. Anything else — typically a 409 such as
 * ALLOCATION_CONFLICT or SLOT_OUT_OF_SERVICE — is returned as a message for an alert inside the open dialog,
 * so the admin sees why the server refused the change.
 */
export function applyErrorsInline<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
  setAlert: (message: string | null) => void,
  aliases: Record<string, string> = {},
): ApiError {
  const apiError = toApiError(error)
  let applied = false
  for (const [field, message] of Object.entries(apiError.fieldErrors)) {
    const target = aliases[field] ?? field
    if (fields.includes(target)) {
      setError(target as Path<T>, { type: 'server', message })
      applied = true
    }
  }
  setAlert(applied ? null : apiError.message)
  return apiError
}
