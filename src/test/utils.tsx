// Test helpers. Component tests talk to the in-browser mock API (a controlled, deterministic fake
// of the Spring Boot contract) — they do not exercise a live backend.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router'
import { Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { completeSignIn } from '@/features/auth/session'
import { mockAdapter } from '@/mocks/mockAdapter'
import { setupMemoryDb } from '@/mocks/store'
import { setApiAdapter, setSocietyIdProvider } from '@/services/apiClient'
import { authService } from '@/services/authService'
import { tokenStore } from '@/services/tokenStore'
import { useAuthStore } from '@/store/authStore'
import { useSocietyStore } from '@/store/societyStore'

export const DEMO = {
  superAdmin: '9876500000',
  greenwoodAdmin: '9876500100',
  multiAdmin: '9876500101',
  lakeviewAdmin: '9876500200',
  /** Greenwood Treasurer: a template staff role (mock only). */
  treasurer: '9876500110',
  resident: '9876543210',
}

/** Fresh mock database and empty session for each test. */
export function setupMockApi() {
  const db = setupMemoryDb()
  setApiAdapter(mockAdapter)
  setSocietyIdProvider(() => useSocietyStore.getState().societyId)
  tokenStore.clear()
  useAuthStore.setState({ status: 'signedOut', user: null, sessionExpired: false })
  useSocietyStore.setState({ societyId: null, societyName: null })
  return db
}

/** Signs in through the real auth flow (request OTP → verify → completeSignIn) against the mock. */
export async function signInAs(mobile: string) {
  const challenge = await authService.requestOtp(mobile)
  const user = await authService.verifyOtp({ mobile, otp: '123456', requestId: challenge.requestId })
  await completeSignIn(user)
  return user
}

export function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity }, mutations: { retry: false } } })
}

/** Renders one page (or a small route tree) inside the providers the app uses. */
export function renderRoute(routes: RouteObject[] | ReactElement, initialEntry = '/') {
  const tree: RouteObject[] = Array.isArray(routes)
    ? routes
    : [{ path: '*', element: routes }]
  const router = createMemoryRouter(tree, { initialEntries: [initialEntry] })
  const queryClient = createTestQueryClient()
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <RouterProvider router={router} />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>,
  )
  return { ...utils, router, queryClient }
}
