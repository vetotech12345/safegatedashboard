# Society & parking — analysis of the existing projects

Inspected on 2026-11-13 before any parking code was written. The Java backend and the Flutter app were only read.

## 1. Where the projects are

| Path in the brief | Result |
| --- | --- |
| `C:\Users\hp\Desktop\mygateapp-admin` | **Does not exist.** The React admin is `C:\Users\hp\Desktop\mygateweb` (package name `mygateapp-admin`). All work and docs are here. |
| `C:\Users\hp\Desktop\mygateapp-backend` | **Does not exist.** The backend is `C:\mygateappbackend\mygateapp-backend` (git `006ceba` "society and vehicle,parking", Flyway V1–V9). Read only. |
| `C:\Users\hp\Desktop\mygateapp` | Flutter app (git `edca1d3`). Read only. |

The backend was **not running** during this work (`localhost:8080` refused connections). It was not started, because
start-up runs Flyway migrations and the brief forbids executing migrations. Every parking screen was therefore
exercised against the in-browser mock only (see §6).

## 2. React admin — state before this work

| Area | Finding |
| --- | --- |
| Stack | React 19.3, TypeScript 7.0, Vite 8, Tailwind 4, React Router 8, TanStack Query 5 / Table 9, Axios, Zustand, React Hook Form + Zod 4, Recharts 3, Radix UI, Sonner, Lucide. No shadcn CLI: same-style components on Radix |
| Entry / routing | `src/main.tsx` → `app/App.tsx` → `app/router.tsx`: lazy page chunks, `RequireAuth` → `AppShell` → `/admin/*` (`RequireSuperAdmin`) and `/society/*` (`RequireSociety`) |
| Auth / session | Mobile + OTP only. Access token in memory, rotating refresh token in `sessionStorage`, single-flight refresh, "session expired" dialog (`services/apiClient.ts`, `services/tokenStore.ts`, `features/auth/*`) |
| Role-based access | `utils/permissions.ts` copies the V8 role grants; `hooks/useAccess` → `can(permission)` hides nav items and buttons. The backend decides every call |
| Society context | `store/societyStore.ts`; sent as `X-Society-Id`; every query key includes the society id |
| API layer | One Axios instance (`api`), `cleanParams`, `ApiError` with kinds `validation / unauthorized / forbidden / notFound / conflict / …` and field errors; `applyServerErrors` maps them onto forms |
| Shared UI | `DataTable` (server pagination + sort + phone cards), `TableToolbar` / `SearchInput` / `FilterSelect`, `ConfirmDialog` (optional/required reason), `StatCard`, `ChartCard` (+ table view), `TrendChart`, `BarList` / `Meter`, `DetailList`, `Timeline`, `StatusBadge` / `statusTone`, `EmptyState` / `ErrorState` / `NotAvailable` / `InlineAlert`, `PageHeader`, `FormField` |
| Modules | Societies (platform), towers & flats, residents, guards & gates, visitors, deliveries, domestic help, complaints, notices, notifications, reports & audit log, users & permissions, settings, profile |
| Vehicles / parking | **None.** Only incidental: `vehicleNumber` on visitors, complaint category `PARKING` |
| Mock mode | `src/mocks/*` swaps only the Axios transport; mirrors backend scoping (403 vs 404), validation and state rules; compiled out of production builds |
| Tests | 48 Vitest tests (6 files) + 20 Playwright tests. Baseline before this work: `npm run build` ✔, `npm test` 48/48 ✔, `npm run lint` ✘ — Oxlint's native binary is blocked by Windows Application Control on this machine (documented in the README; not caused by this work) |

### Existing code that had to change for parking (found by reading)

| File | Problem |
| --- | --- |
| `features/guards/types.ts`, `features/guards/schemas.ts`, `types/labels.ts` | `GuardPermission` knew 3 toggles. V9 adds `VEHICLE_ENTRY`: the edit form of a guard that has it **failed validation and could not be saved**, the badge was empty, and guards created from React never got it (the form sends an explicit list) |
| `utils/permissions.ts` | No V9 permissions → parking navigation could not be gated |
| `types/labels.ts`, `features/notifications/api.ts`, `features/notifications/links.ts` | `PARKING_UPDATE` notifications had no label and no link; six new `referenceType` values unknown |
| `components/layout/navigation.ts`, `Sidebar.tsx`, `GlobalSearch.tsx` | No place for a grouped parking section |

## 3. Backend — parking module (V9)

Packages `vehicle`, `parking`, `parkingpayment`, `parkingreport`; migration `V9__vehicles_and_parking.sql`; contract
`docs/PARKING_API_CONTRACTS.md`. Verified against the controllers and DTO records (field names below are the Java
record components).

| Topic | Finding |
| --- | --- |
| Permissions (V9) | Admins (society + super): `PARKING_VIEW, PARKING_SETTINGS_MANAGE, PARKING_INVENTORY_MANAGE, PARKING_ALLOCATION_MANAGE, VEHICLE_MANAGE, PARKING_RATE_MANAGE, PARKING_PAYMENT_MANAGE, PARKING_LOG_VIEW, PARKING_REPORT_VIEW`. Residents: `PARKING_VIEW, VEHICLE_REGISTER_OWN, PARKING_REQUEST, PARKING_VIEW_OWN`. Guards: `PARKING_VIEW, GATE_VEHICLE_OPERATE` + per-guard toggle `VEHICLE_ENTRY` |
| Tenant isolation | `ParkingAccess` scopes every query to the current society; foreign ids → 404; foreign `X-Society-Id` → 403 |
| Money | `{ amount: "70.80", currency: "INR" }` decimal strings. Quotes, final charges and payment amounts are computed only by `PricingCalculator` on the server |
| Gate writes | Verify / entry / exit / gate payment are **GUARD only**. Admins can only `cancel` a wrongly recorded session. No admin override of entry/exit |
| Approvals | Vehicle approve / reject / suspend, request approve (slot optional; auto-selected) / reject — admins. Registration never grants gate access by itself |
| Payments | Manual office payments (`CASH, UPI_AT_GATE, CARD_AT_GATE, UPI, BANK_TRANSFER`), confirm, fail, refund, waive. **`ONLINE` is not available** (no provider; `onlinePaymentEnabled` always false). Receipts are created by the server on confirmation and are immutable |
| Reports | `overview`, `occupancy`, `sessions?from&to&category&status`, `revenue?from&to` (local dates). Revenue counts only `PAID`/`REFUNDED`; pending is reported separately |
| Live updates | No WebSocket / SSE |
| Enums | Use backend values: vehicle categories add `STAFF` and `EMERGENCY`; slot usages are `RESIDENT, VISITOR, PAID, SOCIETY, STAFF, SERVICE, EMERGENCY, COMMON, RESERVED` (the brief's `SOCIETY_RESERVED` = `RESERVED`, `FLEXIBLE` = `COMMON`); payment `PAID` = the brief's `CONFIRMED` |
| Slot state | Four independent dimensions: `operationalStatus`, `allocated`, `occupied`, `reserved`, plus a combined display `status` (`AVAILABLE, OCCUPIED, RESERVED, BLOCKED`). Allocated ≠ occupied |

## 4. Flutter app — parking flows (read only)

`lib/features/vehicles/*`, `lib/features/parking/*` (resident and guard screens), contract
`docs/PARKING_API_REQUIREMENTS.md`. The backend's `docs/FLUTTER_PARKING_API_MAPPING.md` reports 17 live checks of
the app's data layer against the backend on 2026-11-13.

| Flow | Who | What the admin dashboard does with it |
| --- | --- | --- |
| Register / edit vehicle → `PENDING` | Resident | Approval queue; approve / reject (reason) / suspend (reason) |
| Request additional slot, temporary permit, paid monthly permit | Resident | Parking requests: approve with a chosen or auto-selected slot, or reject with remarks |
| Visitor parking request (auto-approved when the society allows it) | Resident | Visitor parking: pending decisions, upcoming, active, expired |
| Verify vehicle → entry → (gate payment) → exit | Guard | Read-only entry/exit monitoring; session cancel for wrong entries only |
| Paid parking fee display, payment, receipt | Resident / guard | Payments & receipts: manual office payments, confirm, refund, waive |

## 5. Reuse decisions

- One new feature folder `src/features/parking` (vehicles are part of it: same backend scope, shared refs and
  labels). Same file pattern as other modules: `api.ts`, `hooks.ts`, `types.ts`, `schemas.ts`, `components/`, `pages/`.
- Reused: `api` client, `ApiError`, `applyServerErrors`, `DataTable`, toolbar, dialogs, `ConfirmDialog`, `StatCard`,
  `ChartCard`, `TrendChart`, `BarList`, `Meter`, `DetailList`, `Timeline`, `StatusBadge`, `useListParams`,
  `DateRangeFilter`, `downloadCsv`, `FlatPicker`, notifications page.
- No second HTTP client, no new state library, no package changes.

## 6. Verification limits

- Live backend: **not verified** for any parking endpoint (backend not running; not started on purpose).
- Mock: `src/mocks/handlers/parking*.ts` implements the admin-facing parking endpoints with the backend's DTO shapes,
  status codes and main rules (scoping, conflicts, state transitions, pricing). It is a fake for development and
  tests, not proof that the live API behaves the same.
