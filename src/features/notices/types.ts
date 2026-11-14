import type { Instant, UUID } from '@/types/api'

export type NoticeCategory = 'GENERAL' | 'MAINTENANCE' | 'EVENT' | 'FINANCE' | 'SAFETY'
export type NoticeAudience = 'ALL' | 'RESIDENTS' | 'GUARDS' | 'TOWERS'
export type NoticeStatus = 'DRAFT' | 'PUBLISHED'

/** notices/dto/NoticeDtos.AttachmentResponse */
export interface NoticeAttachment {
  id: UUID
  name: string
  url: string
  size: string
}

/** notices/dto/NoticeDtos.NoticeResponse */
export interface Notice {
  id: UUID
  title: string
  body: string
  category: NoticeCategory
  publishedAt: Instant | null
  postedBy: string
  important: boolean
  read: boolean
  /** Display label, e.g. "All residents" */
  audience: string
  audienceType: NoticeAudience
  towerIds: UUID[]
  status: NoticeStatus
  attachments: NoticeAttachment[]
  createdAt: Instant
  updatedAt: Instant
}

/** NoticeDtos.NoticeRequest */
export interface NoticeRequest {
  societyId?: UUID
  title: string
  body: string
  category: NoticeCategory
  important?: boolean
  audience?: NoticeAudience
  towerIds?: UUID[]
  postedBy?: string | null
  /** Create only: publish immediately. */
  publish?: boolean
}

export interface NoticeListQuery {
  category?: NoticeCategory
  includeDrafts?: boolean
  page?: number
  size?: number
}
