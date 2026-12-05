import { z } from 'zod'
import { mobileField, NAME_REGEX, optionalEmail } from '@/features/auth/schemas'

const roleName = z
  .string()
  .trim()
  .min(2, 'Keep the name between 2 and 80 characters')
  .max(80, 'Keep the name between 2 and 80 characters')
const description = z.string().trim().max(200, 'Keep the description under 200 characters')

/** RoleDtos.CreateRoleRequest / UpdateRoleRequest */
export const roleSchema = z.object({
  name: roleName,
  description,
  permissions: z.array(z.string()).min(1, 'Choose at least one permission').max(100, 'Choose at most 100 permissions'),
})
export type RoleForm = z.infer<typeof roleSchema>

/** RoleDtos.DuplicateRoleRequest */
export const duplicateSchema = z.object({ name: roleName, description })
export type DuplicateForm = z.infer<typeof duplicateSchema>

/** RoleDtos.AssignRoleRequest for a person identified by mobile number. The name is used only for a new account. */
export const assignSchema = z.object({
  mobile: mobileField,
  name: z
    .string()
    .trim()
    .refine((v) => v === '' || (v.length >= 2 && v.length <= 60), 'Name must be 2-60 characters')
    .refine((v) => v === '' || NAME_REGEX.test(v), 'Name can only contain letters'),
  email: optionalEmail,
})
export type AssignForm = z.input<typeof assignSchema>
