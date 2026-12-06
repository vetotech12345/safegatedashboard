import {
  ArrowLeftRight,
  BellRing,
  Building,
  Building2,
  CalendarHeart,
  Car,
  ChartColumn,
  ChartNoAxesCombined,
  ChartPie,
  CircleParking,
  DoorOpen,
  Gauge,
  HandHelping,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  Megaphone,
  MessageSquareDot,
  PackageCheck,
  Receipt,
  ReceiptIndianRupee,
  ScrollText,
  Settings,
  ShieldCheck,
  ShieldUser,
  Siren,
  SlidersHorizontal,
  Tags,
  TicketCheck,
  UserCog,
  UserRound,
  UserRoundCheck,
  Users,
  UsersRound,
  Vote,
  Warehouse,
  type LucideIcon,
} from 'lucide-react'
import { NOTICE_WORK, PARKING_MONEY, type Permission } from '@/utils/permissions'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  /** Required permission (UI hint only; the backend authorises every call). */
  permission?: Permission
  /** At least one of these is needed as well (pages shared by several operations, e.g. notices). */
  anyOf?: readonly Permission[]
  /** Extra paths that should highlight this item. */
  matches?: string[]
  keywords?: string
}

export interface NavSection {
  id: 'platform' | 'society' | 'parking'
  title: string
  items: NavItem[]
}

export const platformNav: NavSection = {
  id: 'platform',
  title: 'Platform',
  items: [
    { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard, permission: 'PLATFORM_STATS_VIEW', keywords: 'home overview platform' },
    { label: 'Societies', to: '/admin/societies', icon: Building2, permission: 'PLATFORM_SOCIETY_CREATE', keywords: 'onboarding communities' },
    { label: 'Users & Permissions', to: '/admin/users', icon: UserCog, permission: 'PLATFORM_ADMIN_MANAGE', keywords: 'admins society administrators' },
    { label: 'Role templates', to: '/admin/roles', icon: ShieldUser, permission: 'PLATFORM_ROLE_MANAGE', keywords: 'roles permissions matrix templates treasurer secretary' },
    { label: 'Platform reports', to: '/admin/reports', icon: ChartNoAxesCombined, permission: 'PLATFORM_STATS_VIEW', keywords: 'audit activity analytics' },
    { label: 'Platform settings', to: '/admin/settings', icon: Settings, permission: 'PLATFORM_SETTINGS_MANAGE', keywords: 'configuration' },
  ],
}

export const societyNav: NavSection = {
  id: 'society',
  title: 'Society',
  items: [
    { label: 'Dashboard', to: '/society/dashboard', icon: LayoutDashboard, permission: 'REPORT_VIEW', keywords: 'home overview' },
    { label: 'SOS alerts', to: '/society/sos', icon: Siren, permission: 'EMERGENCY_ALERT_VIEW', keywords: 'emergency panic alarm sos medical fire' },
    { label: 'Towers & Flats', to: '/society/towers', icon: Building, permission: 'STRUCTURE_MANAGE', matches: ['/society/flats'], keywords: 'wings floors units occupancy' },
    { label: 'Residents', to: '/society/residents', icon: Users, permission: 'RESIDENT_VIEW', keywords: 'owners tenants approvals family' },
    { label: 'Security Guards', to: '/society/guards', icon: ShieldCheck, permission: 'GUARD_VIEW', matches: ['/society/gates'], keywords: 'gates shifts staff security' },
    { label: 'Visitors', to: '/society/visitors', icon: DoorOpen, permission: 'VISITOR_LOG_VIEW', keywords: 'guests entry exit invitations gate' },
    { label: 'Gate & kid passes', to: '/society/passes', icon: TicketCheck, permission: 'GATE_PASS_LOG_VIEW', keywords: 'gate pass items shifting kid child exit pass log' },
    { label: 'Deliveries', to: '/society/deliveries', icon: PackageCheck, permission: 'DELIVERY_LOG_VIEW', keywords: 'parcels courier food' },
    { label: 'Domestic Help', to: '/society/domestic-help', icon: HandHelping, permission: 'STAFF_VIEW', keywords: 'maid cook driver staff attendance' },
    { label: 'Complaints', to: '/society/complaints', icon: MessageSquareDot, permission: 'COMPLAINT_VIEW', keywords: 'tickets issues helpdesk' },
    { label: 'Notices', to: '/society/notices', icon: Megaphone, anyOf: NOTICE_WORK, keywords: 'announcements circulars' },
    { label: 'Maintenance billing', to: '/society/billing', icon: ReceiptIndianRupee, permission: 'BILL_VIEW', keywords: 'maintenance bill dues payment defaulters rates invoice' },
    { label: 'Amenities', to: '/society/amenities', icon: CalendarHeart, permission: 'AMENITY_VIEW', keywords: 'clubhouse gym pool court hall booking slots blackout approve' },
    { label: 'Polls & events', to: '/society/community', icon: Vote, permission: 'COMMUNITY_VIEW', keywords: 'poll vote survey event rsvp festival meeting moderation' },
    { label: 'Reports', to: '/society/reports', icon: ChartPie, permission: 'REPORT_VIEW', keywords: 'analytics export csv' },
    { label: 'Team & access', to: '/society/team', icon: UsersRound, permission: 'ROLE_VIEW', matches: ['/society/users'], keywords: 'staff admins committee members users assign roles' },
    { label: 'Roles & permissions', to: '/society/roles', icon: ShieldUser, permission: 'ROLE_VIEW', keywords: 'roles permissions matrix custom templates treasurer secretary' },
    { label: 'Audit log', to: '/society/audit', icon: ScrollText, permission: 'AUDIT_VIEW', keywords: 'activity history changes' },
    { label: 'Settings', to: '/society/settings', icon: Settings, permission: 'SOCIETY_VIEW', keywords: 'profile rules preferences appearance' },
  ],
}

/** Vehicles & parking (backend V9). Shown under the society items when a society is selected. */
export const parkingNav: NavSection = {
  id: 'parking',
  title: 'Parking',
  items: [
    { label: 'Parking overview', to: '/society/parking/overview', icon: Gauge, permission: 'PARKING_REPORT_VIEW', keywords: 'parking dashboard occupancy' },
    { label: 'Vehicles', to: '/society/parking/vehicles', icon: Car, permission: 'VEHICLE_VIEW', keywords: 'vehicle registration approvals number plate' },
    { label: 'Areas & slots', to: '/society/parking/areas', icon: LayoutGrid, permission: 'PARKING_INVENTORY_MANAGE', matches: ['/society/parking/slots'], keywords: 'parking areas slots basement layout bays' },
    { label: 'Allocations & permits', to: '/society/parking/allocations', icon: KeyRound, permission: 'PARKING_ALLOCATION_MANAGE', matches: ['/society/parking/permits'], keywords: 'slot allocation permit assign' },
    { label: 'Parking requests', to: '/society/parking/requests', icon: Inbox, permission: 'PARKING_ALLOCATION_MANAGE', keywords: 'resident parking request approve slot' },
    { label: 'Visitor parking', to: '/society/parking/visitor-parking', icon: UserRoundCheck, permission: 'PARKING_LOG_VIEW', keywords: 'guest vehicle visitor slot' },
    { label: 'Society & common', to: '/society/parking/common', icon: Warehouse, permission: 'VEHICLE_VIEW', keywords: 'society staff service emergency reserved common vehicles' },
    { label: 'Entry / exit log', to: '/society/parking/sessions', icon: ArrowLeftRight, permission: 'PARKING_LOG_VIEW', keywords: 'vehicle movement gate inside sessions monitoring' },
    { label: 'Paid parking', to: '/society/parking/paid', icon: CircleParking, permission: 'PARKING_LOG_VIEW', keywords: 'paid parking sessions permits revenue' },
    { label: 'Parking rates', to: '/society/parking/rates', icon: Tags, permission: 'PARKING_RATE_MANAGE', keywords: 'rate plans pricing tariff hourly daily monthly' },
    { label: 'Payments & receipts', to: '/society/parking/payments', icon: Receipt, permission: 'PARKING_LOG_VIEW', anyOf: PARKING_MONEY, matches: ['/society/parking/receipts'], keywords: 'payments receipts cash upi refund waiver' },
    { label: 'Parking reports', to: '/society/parking/reports', icon: ChartColumn, permission: 'PARKING_REPORT_VIEW', keywords: 'parking analytics revenue occupancy export' },
    { label: 'Parking settings', to: '/society/parking/settings', icon: SlidersHorizontal, permission: 'PARKING_SETTINGS_MANAGE', keywords: 'parking policy rules visitor paid configuration' },
  ],
}

export const accountNav: NavItem[] = [
  { label: 'Notifications', to: '/notifications', icon: BellRing, keywords: 'alerts inbox' },
  { label: 'My profile', to: '/profile', icon: UserRound, keywords: 'account security appearance theme' },
]

/** Whether `has` grants what the item needs: its `permission` (if any) and one of `anyOf` (if given). */
export function navAllowed(item: Pick<NavItem, 'permission' | 'anyOf'>, has: (permission: Permission) => boolean): boolean {
  return (!item.permission || has(item.permission)) && (!item.anyOf || item.anyOf.some(has))
}

export function isItemActive(item: NavItem, pathname: string): boolean {
  return [item.to, ...(item.matches ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`))
}
