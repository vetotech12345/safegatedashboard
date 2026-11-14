import { z } from 'zod'
import { mobileField, optionalEmail, personName } from '@/features/auth/schemas'

/** Rules from society/dto/SocietyDtos.CreateSocietyRequest / UpdateSocietyRequest. */
const details = {
  name: z.string().trim().min(1, 'Name is required').max(120, 'At most 120 characters'),
  addressLine1: z.string().trim().min(1, 'Address is required').max(200, 'At most 200 characters'),
  addressLine2: z.string().trim().max(200, 'At most 200 characters'),
  city: z.string().trim().min(1, 'City is required').max(80, 'At most 80 characters'),
  state: z.string().trim().min(1, 'State is required').max(80, 'At most 80 characters'),
  pinCode: z.string().trim().min(1, 'PIN code is required').regex(/^[A-Za-z0-9 -]{3,10}$/, 'Enter a valid PIN code'),
  country: z.string().trim().max(60, 'At most 60 characters'),
  contactPhone: z
    .string()
    .trim()
    .max(20, 'At most 20 characters')
    .refine((v) => v === '' || /^[+\d][\d\s-]{5,19}$/.test(v), 'Enter a valid phone number'),
  contactEmail: optionalEmail,
  timeZone: z.string().trim().max(40),
}

export const societyCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Society code is required')
    .regex(/^[A-Za-z0-9-]{3,20}$/, 'Code must be 3-20 letters, digits or hyphens')
    .transform((v) => v.toUpperCase()),
  ...details,
  subscriptionPlan: z.enum(['TRIAL', 'BASIC', 'PREMIUM']),
  subscriptionValidUntil: z.string(),
})
export type SocietyCreateForm = z.input<typeof societyCreateSchema>

export const societyUpdateSchema = z.object(details)
export type SocietyUpdateForm = z.input<typeof societyUpdateSchema>

export const societyStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE']),
  subscriptionPlan: z.enum(['TRIAL', 'BASIC', 'PREMIUM']),
  subscriptionValidUntil: z.string(),
  reason: z.string().trim().max(200),
})
export type SocietyStatusForm = z.input<typeof societyStatusSchema>

export const addAdminSchema = z.object({
  name: personName,
  mobile: mobileField,
  email: optionalEmail,
})
export type AddAdminForm = z.input<typeof addAdminSchema>

/** Society settings ranges from SocietyDtos.SettingsDto. */
export const settingsSchema = z.object({
  maxInviteValidityHours: z.number({ message: 'Enter a number' }).int().min(1, 'At least 1').max(720, 'At most 720'),
  approvalTimeoutSeconds: z.number({ message: 'Enter a number' }).int().min(30, 'At least 30').max(3600, 'At most 3600'),
  pendingVisitorExpiryMinutes: z.number({ message: 'Enter a number' }).int().min(5, 'At least 5').max(1440, 'At most 1440'),
  visitorRetentionDays: z.number({ message: 'Enter a number' }).int().min(30, 'At least 30').max(3650, 'At most 3650'),
  visitPurposes: z.string(),
  deliveryCompanies: z.string(),
  deliveryApprovalRules: z.record(z.string(), z.boolean()),
})
export type SettingsForm = z.infer<typeof settingsSchema>
