import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { NotificationPreferences } from '@/features/auth/types'
import { POLL } from '@/services/queryClient'
import { useAuthStore } from '@/store/authStore'
import { notificationsApi } from './api'

const keys = {
  unread: (userId: string | undefined) => ['notifications', userId, 'unread'] as const,
  list: (userId: string | undefined, page: number) => ['notifications', userId, 'list', page] as const,
  prefs: (userId: string | undefined) => ['notifications', userId, 'prefs'] as const,
}

export function useUnreadNotificationCount() {
  const userId = useAuthStore((s) => s.user?.id)
  return useQuery({
    queryKey: keys.unread(userId),
    queryFn: ({ signal }) => notificationsApi.unreadCount(signal),
    enabled: !!userId,
    refetchInterval: POLL.notifications,
  })
}

export function useNotifications(page: number, enabled: boolean) {
  const userId = useAuthStore((s) => s.user?.id)
  return useQuery({
    queryKey: keys.list(userId, page),
    queryFn: ({ signal }) => notificationsApi.list(page, 10, signal),
    enabled: !!userId && enabled,
    placeholderData: keepPreviousData,
  })
}

export function useMarkNotificationRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

export function useNotificationPreferences() {
  const userId = useAuthStore((s) => s.user?.id)
  return useQuery({
    queryKey: keys.prefs(userId),
    queryFn: ({ signal }) => notificationsApi.preferences(signal),
    enabled: !!userId,
  })
}

export function useUpdateNotificationPreferences() {
  const qc = useQueryClient()
  const userId = useAuthStore((s) => s.user?.id)
  return useMutation({
    mutationFn: (prefs: NotificationPreferences) => notificationsApi.updatePreferences(prefs),
    onSuccess: (data) => qc.setQueryData(keys.prefs(userId), data),
  })
}
