import { z } from 'zod'

/** notices/dto/NoticeDtos.NoticeRequest */
export const noticeSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(150, 'At most 150 characters'),
    body: z.string().trim().min(1, 'Message is required').max(5000, 'At most 5000 characters'),
    category: z.enum(['GENERAL', 'MAINTENANCE', 'EVENT', 'FINANCE', 'SAFETY']),
    important: z.boolean(),
    audience: z.enum(['ALL', 'RESIDENTS', 'GUARDS', 'TOWERS']),
    towerIds: z.array(z.string()),
    postedBy: z.string().trim().max(80, 'At most 80 characters'),
  })
  .refine((v) => v.audience !== 'TOWERS' || v.towerIds.length > 0, { message: 'Select at least one tower for a tower notice', path: ['towerIds'] })
export type NoticeForm = z.infer<typeof noticeSchema>

export const ATTACHMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
