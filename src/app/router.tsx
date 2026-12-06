import type { ComponentType } from 'react'
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import type { RouteHandle } from '@/components/layout/Breadcrumbs'
import { AuthLoadingScreen } from '@/features/auth/components/AuthLoadingScreen'
import { RedirectIfSignedIn, RequireAuth, RequirePermission, RequireSuperAdmin } from '@/features/auth/guards'
import { RequireSociety } from '@/features/societies/components/RequireSociety'
import { RootLayout } from './RootLayout'
import { NotFoundPage, RouteErrorPage } from './RouteErrorPage'

type Loader = () => Promise<Record<string, unknown>>

/** Lazy route: each page is its own chunk. */
function page(loader: Loader, exportName: string, crumb?: string): Pick<RouteObject, 'lazy' | 'handle'> {
  return {
    lazy: async () => ({ Component: (await loader())[exportName] as ComponentType }),
    ...(crumb ? { handle: { crumb } satisfies RouteHandle } : {}),
  }
}

const auth = () => import('@/features/auth/pages')
const landing = () => import('@/features/landing/pages')
const dashboard = () => import('@/features/dashboard/pages')
const societies = () => import('@/features/societies/pages')
const towers = () => import('@/features/towers/pages')
const flats = () => import('@/features/flats/pages')
const residents = () => import('@/features/residents/pages')
const guards = () => import('@/features/guards/pages')
const visitors = () => import('@/features/visitors/pages')
const deliveries = () => import('@/features/deliveries/pages')
const staff = () => import('@/features/domestic-help/pages')
const complaints = () => import('@/features/complaints/pages')
const notices = () => import('@/features/notices/pages')
const reports = () => import('@/features/reports/pages')
const users = () => import('@/features/users/pages')
const roles = () => import('@/features/roles/pages')
const settings = () => import('@/features/settings/pages')
const notifications = () => import('@/features/notifications/pages')
const sos = () => import('@/features/sos/pages')
const community = () => import('@/features/community/pages')
const passes = () => import('@/features/passes/pages')
const amenities = () => import('@/features/amenities/pages')
const billing = () => import('@/features/billing/pages')
// Vehicles & parking: one chunk per page group.
const parkingOverview = () => import('@/features/parking/pages/ParkingOverviewPage')
const parkingVehicles = () => import('@/features/parking/pages/VehiclesPages')
const parkingInventory = () => import('@/features/parking/pages/InventoryPages')
const parkingAllocations = () => import('@/features/parking/pages/AllocationPages')
const parkingRequests = () => import('@/features/parking/pages/RequestPages')
const parkingCommon = () => import('@/features/parking/pages/CommonParkingPage')
const parkingSessions = () => import('@/features/parking/pages/SessionPages')
const parkingPaid = () => import('@/features/parking/pages/PaidParkingPages')
const parkingPayments = () => import('@/features/parking/pages/PaymentPages')
const parkingReports = () => import('@/features/parking/pages/ParkingReportsPage')
const parkingSettings = () => import('@/features/parking/pages/ParkingSettingsPage')

/** /society/parking/* (backend V9). Guarded by PARKING_VIEW; the backend authorises every call. */
const parkingRoutes: RouteObject = {
  path: 'parking',
  element: <RequirePermission permission="PARKING_VIEW" />,
  handle: { crumb: 'Parking' } satisfies RouteHandle,
  children: [
    { index: true, element: <Navigate to="/society/parking/overview" replace /> },
    { path: 'overview', ...page(parkingOverview, 'ParkingOverviewPage', 'Overview') },
    {
      path: 'vehicles',
      handle: { crumb: 'Vehicles' } satisfies RouteHandle,
      children: [
        { index: true, ...page(parkingVehicles, 'VehiclesPage') },
        { path: ':id', ...page(parkingVehicles, 'VehicleDetailPage', 'Details') },
      ],
    },
    {
      path: 'areas',
      handle: { crumb: 'Areas & slots' } satisfies RouteHandle,
      children: [
        { index: true, ...page(parkingInventory, 'ParkingAreasPage') },
        { path: ':id', ...page(parkingInventory, 'ParkingAreaDetailPage', 'Area') },
      ],
    },
    { path: 'slots', ...page(parkingInventory, 'ParkingSlotsPage', 'All slots') },
    { path: 'allocations', ...page(parkingAllocations, 'AllocationsPage', 'Allocations') },
    { path: 'permits', ...page(parkingAllocations, 'PermitsPage', 'Permits') },
    {
      path: 'requests',
      handle: { crumb: 'Parking requests' } satisfies RouteHandle,
      children: [
        { index: true, ...page(parkingRequests, 'ParkingRequestsPage') },
        { path: ':id', ...page(parkingRequests, 'ParkingRequestDetailPage', 'Details') },
      ],
    },
    { path: 'visitor-parking', ...page(parkingRequests, 'VisitorParkingPage', 'Visitor parking') },
    { path: 'common', ...page(parkingCommon, 'CommonParkingPage', 'Society & common') },
    {
      path: 'sessions',
      handle: { crumb: 'Entry / exit' } satisfies RouteHandle,
      children: [
        { index: true, ...page(parkingSessions, 'VehicleMovementsPage') },
        { path: ':id', ...page(parkingSessions, 'SessionDetailPage', 'Session') },
      ],
    },
    { path: 'paid', ...page(parkingPaid, 'PaidParkingPage', 'Paid parking') },
    { path: 'rates', ...page(parkingPaid, 'RatesPage', 'Rates') },
    {
      path: 'payments',
      handle: { crumb: 'Payments' } satisfies RouteHandle,
      children: [
        { index: true, ...page(parkingPayments, 'PaymentsPage') },
        { path: ':id', ...page(parkingPayments, 'PaymentDetailPage', 'Payment') },
      ],
    },
    { path: 'receipts/:id', ...page(parkingPayments, 'ReceiptPage', 'Receipt') },
    { path: 'reports', ...page(parkingReports, 'ParkingReportsPage', 'Reports') },
    { path: 'settings', ...page(parkingSettings, 'ParkingSettingsPage', 'Settings') },
  ],
}

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    // Shown while the first lazy page chunk loads.
    hydrateFallbackElement: <AuthLoadingScreen label="Loading…" />,
    children: [
      {
        element: <RedirectIfSignedIn />,
        children: [
          // "/" is the public landing page; signed-in admins are redirected to their home instead.
          { index: true, ...page(landing, 'LandingPage') },
          { path: '/login', ...page(auth, 'LoginPage') },
          { path: '/verify-otp', ...page(auth, 'VerifyOtpPage') },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: 'unauthorized', ...page(auth, 'UnauthorizedPage', 'Access denied') },
              { path: 'profile', ...page(settings, 'ProfilePage', 'My profile') },
              { path: 'notifications', ...page(notifications, 'NotificationsPage', 'Notifications') },
              {
                path: 'admin',
                element: <RequireSuperAdmin />,
                handle: { crumb: 'Platform' } satisfies RouteHandle,
                children: [
                  { index: true, element: <Navigate to="/admin/dashboard" replace /> },
                  { path: 'dashboard', ...page(dashboard, 'SuperAdminDashboardPage', 'Dashboard') },
                  {
                    path: 'societies',
                    handle: { crumb: 'Societies' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(societies, 'SocietiesPage') },
                      { path: 'new', ...page(societies, 'SocietyFormPage', 'New society') },
                      {
                        path: ':id',
                        handle: { crumb: 'Details' } satisfies RouteHandle,
                        children: [
                          { index: true, ...page(societies, 'SocietyDetailPage') },
                          { path: 'edit', ...page(societies, 'SocietyFormPage', 'Edit') },
                        ],
                      },
                    ],
                  },
                  { path: 'users', ...page(users, 'PlatformUsersPage', 'Users & Permissions') },
                  {
                    path: 'roles',
                    handle: { crumb: 'Role templates' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(roles, 'PlatformRolesPage') },
                      {
                        path: ':code',
                        handle: { crumb: 'Details' } satisfies RouteHandle,
                        children: [
                          { index: true, ...page(roles, 'PlatformRoleDetailPage') },
                          { path: 'edit', ...page(roles, 'PlatformRoleFormPage', 'Edit') },
                        ],
                      },
                    ],
                  },
                  { path: 'reports', ...page(reports, 'PlatformReportsPage', 'Platform reports') },
                  { path: 'settings', ...page(settings, 'PlatformSettingsPage', 'Platform settings') },
                ],
              },
              {
                path: 'society',
                element: <RequireSociety />,
                handle: { crumb: 'Society' } satisfies RouteHandle,
                children: [
                  { index: true, element: <Navigate to="/society/dashboard" replace /> },
                  { path: 'dashboard', ...page(dashboard, 'SocietyDashboardPage', 'Dashboard') },
                  {
                    // SOS monitor (proposed contract, mock-first).
                    path: 'sos',
                    element: <RequirePermission permission="EMERGENCY_ALERT_VIEW" />,
                    children: [{ index: true, ...page(sos, 'SosMonitorPage', 'SOS alerts') }],
                  },
                  {
                    // Polls & events moderation (proposed contract, mock-first).
                    path: 'community',
                    element: <RequirePermission permission="COMMUNITY_VIEW" />,
                    children: [{ index: true, ...page(community, 'CommunityPage', 'Polls & events') }],
                  },
                  {
                    // Gate pass & kid exit pass log (proposed contract, mock-first, read-only).
                    path: 'passes',
                    element: <RequirePermission permission="GATE_PASS_LOG_VIEW" />,
                    children: [{ index: true, ...page(passes, 'PassesPage', 'Gate & kid passes') }],
                  },
                  {
                    // Amenity booking (contract proposed by the dashboard: docs/contracts/amenities.md).
                    path: 'amenities',
                    element: <RequirePermission permission="AMENITY_VIEW" />,
                    handle: { crumb: 'Amenities' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(amenities, 'AmenitiesPage') },
                      { path: 'bookings', ...page(amenities, 'BookingsPage', 'Bookings') },
                      { path: ':id', ...page(amenities, 'AmenityDetailPage', 'Details') },
                    ],
                  },
                  {
                    // Maintenance billing (contract proposed by the dashboard: docs/contracts/billing.md).
                    path: 'billing',
                    element: <RequirePermission permission="BILL_VIEW" />,
                    handle: { crumb: 'Maintenance billing' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(billing, 'BillsPage') },
                      { path: 'generate', ...page(billing, 'GenerateBillsPage', 'Generate bills') },
                      { path: 'settings', ...page(billing, 'RateConfigPage', 'Rates') },
                      { path: 'defaulters', ...page(billing, 'DefaultersPage', 'Defaulters') },
                    ],
                  },
                  { path: 'towers', ...page(towers, 'TowersPage', 'Towers & Flats') },
                  {
                    path: 'flats',
                    handle: { crumb: 'Flats' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(flats, 'FlatsPage') },
                      { path: ':id', ...page(flats, 'FlatDetailPage', 'Details') },
                    ],
                  },
                  {
                    path: 'residents',
                    handle: { crumb: 'Residents' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(residents, 'ResidentsPage') },
                      { path: 'pending', ...page(residents, 'PendingResidentsPage', 'Pending approvals') },
                      { path: ':id', ...page(residents, 'ResidentDetailPage', 'Details') },
                    ],
                  },
                  {
                    path: 'guards',
                    handle: { crumb: 'Security guards' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(guards, 'GuardsPage') },
                      { path: ':id', ...page(guards, 'GuardDetailPage', 'Details') },
                    ],
                  },
                  { path: 'gates', ...page(guards, 'GatesPage', 'Gates') },
                  {
                    path: 'visitors',
                    handle: { crumb: 'Visitors' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(visitors, 'VisitorsPage') },
                      { path: ':id', ...page(visitors, 'VisitorDetailPage', 'Details') },
                    ],
                  },
                  {
                    path: 'deliveries',
                    handle: { crumb: 'Deliveries' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(deliveries, 'DeliveriesPage') },
                      { path: ':id', ...page(deliveries, 'DeliveryDetailPage', 'Details') },
                    ],
                  },
                  {
                    path: 'domestic-help',
                    handle: { crumb: 'Domestic help' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(staff, 'StaffPage') },
                      { path: ':id', ...page(staff, 'StaffDetailPage', 'Profile') },
                    ],
                  },
                  {
                    path: 'complaints',
                    handle: { crumb: 'Complaints' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(complaints, 'ComplaintsPage') },
                      { path: ':id', ...page(complaints, 'ComplaintDetailPage', 'Details') },
                    ],
                  },
                  {
                    path: 'notices',
                    handle: { crumb: 'Notices' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(notices, 'NoticesPage') },
                      { path: 'new', ...page(notices, 'NoticeFormPage', 'New notice') },
                      { path: ':id', ...page(notices, 'NoticeDetailPage', 'Details') },
                      { path: ':id/edit', ...page(notices, 'NoticeFormPage', 'Edit') },
                    ],
                  },
                  { path: 'reports', ...page(reports, 'SocietyReportsPage', 'Reports') },
                  // Replaced by "Team & access" (configurable roles); old links keep working.
                  { path: 'users', element: <Navigate to="/society/team" replace /> },
                  {
                    path: 'team',
                    element: <RequirePermission permission="ROLE_VIEW" />,
                    handle: { crumb: 'Team & access' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(roles, 'TeamPage') },
                      { path: ':userId', ...page(roles, 'MemberAccessPage', 'Access') },
                    ],
                  },
                  {
                    path: 'roles',
                    element: <RequirePermission permission="ROLE_VIEW" />,
                    handle: { crumb: 'Roles & permissions' } satisfies RouteHandle,
                    children: [
                      { index: true, ...page(roles, 'SocietyRolesPage') },
                      { path: 'new', ...page(roles, 'SocietyRoleFormPage', 'New role') },
                      {
                        path: ':code',
                        handle: { crumb: 'Details' } satisfies RouteHandle,
                        children: [
                          { index: true, ...page(roles, 'SocietyRoleDetailPage') },
                          { path: 'edit', ...page(roles, 'SocietyRoleFormPage', 'Edit') },
                        ],
                      },
                    ],
                  },
                  { path: 'audit', ...page(reports, 'AuditLogPage', 'Audit log') },
                  { path: 'settings', ...page(settings, 'SocietySettingsPage', 'Settings') },
                  parkingRoutes,
                ],
              },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
]

export function createAppRouter() {
  return createBrowserRouter(routes)
}
