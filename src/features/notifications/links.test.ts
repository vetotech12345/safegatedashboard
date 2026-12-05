import { describe, expect, it } from 'vitest'
import { notificationLink } from './links'

describe('notificationLink', () => {
  it('opens Pending approvals for a resident request (sent without a reference)', () => {
    expect(notificationLink({ title: 'New resident request', referenceType: null, referenceId: null })).toBe('/society/residents/pending')
  })

  it('still uses the reference when one is present', () => {
    expect(notificationLink({ title: 'New complaint CMP-1001', referenceType: 'COMPLAINT', referenceId: 'c1' })).toBe('/society/complaints/c1')
  })

  it('has no link for other notifications without a reference', () => {
    expect(notificationLink({ title: 'Society settings updated', referenceType: null, referenceId: null })).toBeNull()
  })
})
