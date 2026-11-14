import { z } from 'zod'
import { mobileField, personName } from '@/features/auth/schemas'

const time = z.string().refine((v) => v === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), 'Use HH:MM')
const permissions = z.array(z.enum(['VISITOR_ENTRY', 'DELIVERY_ENTRY', 'STAFF_ATTENDANCE', 'VEHICLE_ENTRY']))

/** guards/dto/GuardDtos.CreateGuardRequest */
export const createGuardSchema = z
  .object({
    name: personName,
    mobile: mobileField,
    employeeCode: z.string().trim().max(30, 'At most 30 characters'),
    agencyName: z.string().trim().max(100, 'At most 100 characters'),
    permissions,
    gateId: z.string(),
    shiftName: z.string().trim().max(40, 'At most 40 characters'),
    shiftStart: time,
    shiftEnd: time,
  })
  .refine((v) => !v.gateId || (v.shiftStart === '') === (v.shiftEnd === ''), { message: 'Enter both start and end, or neither', path: ['shiftEnd'] })
export type CreateGuardForm = z.input<typeof createGuardSchema>

/** GuardDtos.UpdateGuardRequest */
export const updateGuardSchema = z.object({
  name: personName,
  employeeCode: z.string().trim().max(30, 'At most 30 characters'),
  agencyName: z.string().trim().max(100, 'At most 100 characters'),
  permissions,
})
export type UpdateGuardForm = z.infer<typeof updateGuardSchema>

/** GuardDtos.AssignGateRequest */
export const assignSchema = z
  .object({
    gateId: z.string().min(1, 'Select a gate'),
    shiftName: z.string().trim().max(40, 'At most 40 characters'),
    shiftStart: time,
    shiftEnd: time,
  })
  .refine((v) => (v.shiftStart === '') === (v.shiftEnd === ''), { message: 'Enter both start and end, or neither', path: ['shiftEnd'] })
export type AssignForm = z.infer<typeof assignSchema>

/** GuardDtos.CreateGateRequest / UpdateGateRequest */
export const gateSchema = z.object({
  name: z.string().trim().min(1, 'Gate name is required').max(60, 'At most 60 characters'),
  gateType: z.enum(['MAIN', 'SERVICE', 'PEDESTRIAN', 'VEHICLE', 'OTHER']),
})
export type GateForm = z.infer<typeof gateSchema>

export const SHIFT_PRESETS = [
  { label: 'Day shift', start: '08:00', end: '20:00' },
  { label: 'Night shift', start: '20:00', end: '08:00' },
  { label: 'Morning shift', start: '06:00', end: '14:00' },
  { label: 'Evening shift', start: '14:00', end: '22:00' },
]
