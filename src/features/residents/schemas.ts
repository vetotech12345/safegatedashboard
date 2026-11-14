import { z } from 'zod'
import { mobileField, optionalEmail, personName } from '@/features/auth/schemas'

/** residents/dto/ResidentDtos.CreateResidentRequest */
export const residentSchema = z.object({
  name: personName,
  mobile: mobileField,
  email: optionalEmail,
  flatId: z.string().min(1, 'Select a flat'),
  occupancy: z.enum(['OWNER', 'TENANT']),
  primary: z.boolean(),
  startDate: z.string(),
})
export type ResidentForm = z.input<typeof residentSchema>

/** ResidentDtos.UpdateResidentRequest */
export const editResidentSchema = z.object({
  name: personName,
  email: optionalEmail,
  occupancy: z.enum(['OWNER', 'TENANT']),
  primary: z.boolean(),
})
export type EditResidentForm = z.infer<typeof editResidentSchema>

/** ResidentDtos.TransferRequest */
export const transferSchema = z.object({
  flatId: z.string().min(1, 'Select the new flat'),
  occupancy: z.enum(['OWNER', 'TENANT']),
  startDate: z.string(),
  reason: z.string().trim().max(200, 'At most 200 characters'),
})
export type TransferForm = z.infer<typeof transferSchema>

/** ResidentDtos.EndResidencyRequest */
export const endSchema = z.object({
  endDate: z.string(),
  reason: z.string().trim().max(200, 'At most 200 characters'),
})
export type EndForm = z.infer<typeof endSchema>
