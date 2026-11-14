import { z } from 'zod'

const optionalInt = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((v) => v === '' || (/^-?\d+$/.test(v) && Number(v) >= min && Number(v) <= max), `Enter a whole number from ${min} to ${max}`)

/** flats/dto/FlatDtos.CreateTowerRequest / UpdateTowerRequest */
export const towerSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Tower code is required')
    .regex(/^[A-Za-z0-9-]{1,10}$/, 'Code must be 1-10 letters, digits or hyphens')
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(1, 'Tower name is required').max(60, 'At most 60 characters'),
  floorCount: optionalInt(0, 200),
  status: z.enum(['ACTIVE', 'INACTIVE']),
})
export type TowerForm = z.input<typeof towerSchema>

export const wingSchema = z.object({
  name: z.string().trim().min(1, 'Wing name is required').max(40, 'At most 40 characters'),
})
export type WingForm = z.infer<typeof wingSchema>

/** FlatDtos.BulkCreateFlatsRequest */
export const bulkFlatsSchema = z
  .object({
    towerId: z.string().min(1, 'Select a tower'),
    wingId: z.string(),
    fromFloor: z.number({ message: 'Enter a floor' }).int().min(-5).max(200),
    toFloor: z.number({ message: 'Enter a floor' }).int().min(-5).max(200),
    unitsPerFloor: z.number({ message: 'Enter a number' }).int().min(1, 'At least 1').max(50, 'At most 50'),
    flatType: z.string().trim().max(20),
  })
  .refine((v) => v.toFloor >= v.fromFloor, { message: 'Must not be below the first floor', path: ['toFloor'] })
export type BulkFlatsForm = z.infer<typeof bulkFlatsSchema>

/** Same numbering as the backend: floor 12 unit 4 → "1204"; ground → "G04"; basement 1 → "B104". */
export function previewFlatNumber(floor: number, unit: number) {
  const u = String(unit).padStart(2, '0')
  if (floor === 0) return `G${u}`
  if (floor < 0) return `B${Math.abs(floor)}${u}`
  return `${floor}${u}`
}
