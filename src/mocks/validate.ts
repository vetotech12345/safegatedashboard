// DEVELOPMENT ONLY. Mirrors the backend's bean-validation messages so forms show the same errors.

import { fail } from './http'

export const NAME_RE = /^[A-Za-z][A-Za-z .'-]*$/
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export class Validator {
  private readonly errors: { field: string; message: string }[] = []

  check(ok: boolean, field: string, message: string) {
    if (!ok && !this.errors.some((e) => e.field === field)) this.errors.push({ field, message })
    return this
  }

  name(value: unknown, field = 'name', required = true) {
    const v = typeof value === 'string' ? value.trim() : ''
    if (!v) return this.check(!required, field, 'Name is required')
    this.check(v.length >= 2 && v.length <= 60, field, 'Name must be 2-60 characters')
    return this.check(NAME_RE.test(v), field, 'Name can only contain letters')
  }

  email(value: unknown, field = 'email') {
    const v = typeof value === 'string' ? value.trim() : ''
    return this.check(!v || EMAIL_RE.test(v), field, 'Enter a valid email address')
  }

  required(value: unknown, field: string, message: string) {
    return this.check(value !== undefined && value !== null && String(value).trim() !== '', field, message)
  }

  maxLength(value: unknown, max: number, field: string, message = `Must be at most ${max} characters`) {
    return this.check(typeof value !== 'string' || value.length <= max, field, message)
  }

  done() {
    if (this.errors.length) throw fail.validation(this.errors)
  }
}

/** common/MobileNumbers.normalize for +91. */
export function normalizeMobile(mobile: unknown, field = 'mobile'): string {
  let digits = String(mobile ?? '').replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  if (!/^[6-9]\d{9}$/.test(digits)) throw fail.field('VALIDATION_FAILED', field, 'Enter a valid 10-digit mobile number')
  return digits
}

export function trimToNull(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const t = value.trim()
  return t === '' ? null : t
}

export function todayLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
