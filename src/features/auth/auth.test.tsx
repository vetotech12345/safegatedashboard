import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { HomeRedirect, RequireAuth, RequireSuperAdmin } from '@/features/auth/guards'
import { RequireSociety } from '@/features/societies/components/RequireSociety'
import { useAuthStore } from '@/store/authStore'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { LoginPage } from './pages/LoginPage'
import { UnauthorizedPage } from './pages/UnauthorizedPage'
import { VerifyOtpPage } from './pages/VerifyOtpPage'

const authRoutes = [
  { path: '/login', element: <LoginPage /> },
  { path: '/verify-otp', element: <VerifyOtpPage /> },
  { path: '/society/dashboard', element: <h1>Society home</h1> },
  { path: '/admin/dashboard', element: <h1>Platform home</h1> },
]

beforeEach(() => {
  setupMockApi()
})

describe('login', () => {
  it('validates the mobile number before calling the backend', async () => {
    const user = userEvent.setup()
    renderRoute(authRoutes, '/login')
    await user.click(screen.getByRole('button', { name: /send code/i }))
    expect(await screen.findByText('Enter a mobile number')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/mobile number/i), '12345')
    await user.click(screen.getByRole('button', { name: /send code/i }))
    expect(await screen.findByText('Enter a valid 10-digit mobile number')).toBeInTheDocument()
  })

  it('shows the backend message for an unregistered number', async () => {
    const user = userEvent.setup()
    renderRoute(authRoutes, '/login')
    await user.type(screen.getByLabelText(/mobile number/i), '9123400000')
    await user.click(screen.getByRole('button', { name: /send code/i }))
    expect(await screen.findByText(/not registered with any society/i)).toBeInTheDocument()
  })

  it('signs a society admin in with OTP and opens the society dashboard', async () => {
    const user = userEvent.setup()
    renderRoute(authRoutes, '/login')
    await user.type(screen.getByLabelText(/mobile number/i), DEMO.greenwoodAdmin)
    await user.click(screen.getByRole('button', { name: /send code/i }))
    await user.type(await screen.findByLabelText(/verification code/i), '123456')
    expect(await screen.findByRole('heading', { name: 'Society home' })).toBeInTheDocument()
    expect(useAuthStore.getState().status).toBe('signedIn')
    expect(useSocietyStore.getState().societyName).toBe('Greenwood Residency')
  })

  it('rejects a wrong OTP with the backend message', async () => {
    const user = userEvent.setup()
    renderRoute(authRoutes, '/login')
    await user.type(screen.getByLabelText(/mobile number/i), DEMO.greenwoodAdmin)
    await user.click(screen.getByRole('button', { name: /send code/i }))
    await user.type(await screen.findByLabelText(/verification code/i), '000000')
    expect(await screen.findByText(/incorrect code\. 4 attempts left/i)).toBeInTheDocument()
  })

  it('blocks residents: the dashboard is for administrators only', async () => {
    const user = userEvent.setup()
    renderRoute(authRoutes, '/login')
    await user.type(screen.getByLabelText(/mobile number/i), DEMO.resident)
    await user.click(screen.getByRole('button', { name: /send code/i }))
    await user.type(await screen.findByLabelText(/verification code/i), '123456')
    expect(await screen.findByText(/this dashboard is for administrators/i)).toBeInTheDocument()
    expect(useAuthStore.getState().status).toBe('signedOut')
  })
})

describe('role-based routing', () => {
  const appRoutes = [
    { path: '/login', element: <h1>Login</h1> },
    { path: '/unauthorized', element: <UnauthorizedPage /> },
    {
      element: <RequireAuth />,
      children: [
        { path: '/', element: <HomeRedirect /> },
        { path: '/admin', element: <RequireSuperAdmin />, children: [{ path: 'dashboard', element: <h1>Platform home</h1> }] },
        { path: '/society', element: <RequireSociety />, children: [{ path: 'dashboard', element: <h1>Society home</h1> }] },
      ],
    },
  ]

  it('sends signed-out users to the login page', async () => {
    useAuthStore.setState({ status: 'signedOut' })
    renderRoute(appRoutes, '/society/dashboard')
    expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument()
  })

  it('keeps society admins out of platform pages', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderRoute(appRoutes, '/admin/dashboard')
    expect(await screen.findByText(/don't have access to this page/i)).toBeInTheDocument()
  })

  it('lets super admins open platform pages and asks them to pick a society', async () => {
    await signInAs(DEMO.superAdmin)
    const { router } = renderRoute(appRoutes, '/')
    expect(await screen.findByRole('heading', { name: 'Platform home' })).toBeInTheDocument()
    await router.navigate('/society/dashboard')
    expect(await screen.findByRole('heading', { name: 'Choose a society' })).toBeInTheDocument()
  })

  it('ignores a stored society the admin does not belong to', async () => {
    // A society id left in browser storage (or tampered with) is not proof of access.
    useSocietyStore.setState({ societyId: '00000000-0000-4000-8000-000000000000', societyName: 'Someone else' })
    await signInAs(DEMO.greenwoodAdmin)
    expect(useSocietyStore.getState().societyName).toBe('Greenwood Residency')
  })

  it('lets a two-society admin keep their chosen society', async () => {
    const user = await signInAs(DEMO.multiAdmin)
    const lakeview = user.memberships.find((m) => m.societyName === 'Lakeview Towers')!
    useSocietyStore.getState().selectSociety(lakeview.societyId, lakeview.societyName)
    await signInAs(DEMO.multiAdmin)
    await waitFor(() => expect(useSocietyStore.getState().societyName).toBe('Lakeview Towers'))
  })
})
