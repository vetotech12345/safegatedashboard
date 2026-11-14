import { z } from 'zod'

/** Indian mobile numbers: 10 digits starting 6–9 (backend common/MobileNumbers.java, same as Flutter). */
export const MOBILE_REGEX = /^[6-9]\d{9}$/

export function normalizeMobile(value: string): string {
  let digits = value.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  return digits
}

export const mobileField = z
  .string()
  .trim()
  .min(1, 'Enter a mobile number')
  .transform(normalizeMobile)
  .refine((v) => MOBILE_REGEX.test(v), 'Enter a valid 10-digit mobile number')

/** Same rule as the backend NAME_PATTERN: letters, spaces, dot, apostrophe, hyphen; starts with a letter. */
export const NAME_REGEX = /^[A-Za-z][A-Za-z .'-]*$/

export const personName = z
  .string()
  .trim()
  .min(2, 'Name must be 2-60 characters')
  .max(60, 'Name must be 2-60 characters')
  .regex(NAME_REGEX, 'Name can only contain letters')

/** Optional email: empty string allowed, sent as null. */
export const optionalEmail = z
  .string()
  .trim()
  .max(254)
  .refine((v) => v === '' || z.email().safeParse(v).success, 'Enter a valid email address')

export const loginSchema = z.object({ mobile: mobileField })
export type LoginForm = z.input<typeof loginSchema>

export const otpSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
})
export type OtpForm = z.infer<typeof otpSchema>

export const profileSchema = z.object({ name: personName, email: optionalEmail })
export type ProfileForm = z.infer<typeof profileSchema>
