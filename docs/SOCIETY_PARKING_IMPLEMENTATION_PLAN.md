# Society & parking — implementation plan

Extension of the existing admin (`src/`), no new app, no package changes. Order follows the brief's stages; each
stage ends with typecheck + tests.

## Structure

```text
src/features/parking/
  types.ts        DTOs (Java record names), enums
  labels.ts       enum labels, status tones
  api.ts          vehiclesApi, parkingApi (one Axios client: services/apiClient)
  hooks.ts        TanStack Query keys (always include societyId), queries, mutations + invalidation
  schemas.ts      Zod form schemas (backend limits)
  money.ts        format server Money (₹ for INR) — formatting only, never arithmetic on fees
  components/     badges, money, slot grid + legend + panel, dialogs (vehicle, area, slot, allocation,
                  permit, decision, rate, quote, payment), receipt, section tabs
  pages/          one page per route (lazy chunk via pages/index.ts)
src/mocks/
  parkingDb.ts            mock rows (DEVELOPMENT ONLY)
  parkingSeed.ts          fictional parking data for Greenwood and Lakeview
  parkingModel.ts         slot states, DTO mappers, pricing (mirrors PricingCalculator)
  handlers/parking*.ts    admin-facing endpoints with backend codes and rules
```

## Routes (inside `RequireSociety`)

| Route | Page | Nav permission |
| --- | --- | --- |
| `/society/parking/overview` | Parking overview | `PARKING_REPORT_VIEW` |
| `/society/parking/vehicles`, `/:id` | Vehicles (tabs: all, approvals, per category), details | `VEHICLE_MANAGE` |
| `/society/parking/areas`, `/:id` | Areas; area details with slot layout | `PARKING_INVENTORY_MANAGE` |
| `/society/parking/slots` | All slots (status views, filters) | `PARKING_INVENTORY_MANAGE` |
| `/society/parking/allocations` | Allocations | `PARKING_ALLOCATION_MANAGE` |
| `/society/parking/permits` | Permits | `PARKING_ALLOCATION_MANAGE` |
| `/society/parking/requests`, `/:id` | Resident requests, decision page | `PARKING_ALLOCATION_MANAGE` |
| `/society/parking/visitor-parking` | Visitor parking | `PARKING_LOG_VIEW` |
| `/society/parking/common` | Society & common parking | `VEHICLE_MANAGE` |
| `/society/parking/sessions`, `/:id` | Entry / exit monitoring, session details | `PARKING_LOG_VIEW` |
| `/society/parking/paid` | Paid parking | `PARKING_LOG_VIEW` |
| `/society/parking/rates` | Rate plans + fee preview | `PARKING_RATE_MANAGE` |
| `/society/parking/payments`, `/:id` | Payments, payment details | `PARKING_PAYMENT_MANAGE` |
| `/society/parking/receipts/:id` | Printable receipt | `PARKING_PAYMENT_MANAGE` |
| `/society/parking/reports` | Parking reports & revenue | `PARKING_REPORT_VIEW` |
| `/society/parking/settings` | Society parking settings | `PARKING_SETTINGS_MANAGE` |

Sidebar: new grouped **Parking** section under the society items (same visual language). Existing entries unchanged.

## Stages and outcome (13–14 Nov 2026)

| Stage | Work | Outcome |
| --- | --- | --- |
| A Analysis | Four docs in `docs/` | ✔ Done |
| B Society | Permissions (V9), guard `VEHICLE_ENTRY` fix, notification label/links/preference, dashboard parking cards, parking summary on the platform society page and a Parking tab in society settings, parking settings page | ✔ Done |
| C Vehicles | List with category tabs, approval queue, filters, sort, page export; register (any category), details, edit, approve / reject / suspend / reinstate, deactivate, movement history | ✔ Done |
| D Inventory | Areas (cards, live counts), slots, bulk create, schematic layout grid + legend + details panel, status views, reserve / out of service, allocations (new, extend, change vehicle, reassign, suspend/resume, cancel), permits (issue, revoke), conflict handling | ✔ Done |
| E Operations | Resident requests + decision page (auto or chosen slot, availability), visitor parking, society/common parking, entry/exit monitoring (15 s polling, last-updated time), session details with timeline and wrong-entry cancel | ✔ Done |
| F Paid parking | Paid dashboard, rate plans (create/edit/activate) + server fee preview, payments (office payment found by vehicle number, confirm, fail, refund, waive), payment details, printable receipts | ✔ Done |
| G Reports | Overview, occupancy by area/usage, entries per day/week, revenue per day/month/method/purpose, category, payment status and visitor activity distributions, sessions report table, CSV export, print | ✔ Done (daily entry series built from loaded sessions — MP-10) |
| H Integration | Mock handlers for every admin call with backend error codes; contract tests (tenant isolation, conflicts, usage rules, server-only amounts, pending ≠ revenue, guard-only gate actions) | ✔ Mock only — live backend **not** verified (not running; not started because start-up runs migrations) |
| I Polish | Tests for the 20 brief areas, build, lint, visual review (desktop + phone screenshots), README + docs | ✔ Typecheck, build, 91 unit/component tests, 32 e2e runs pass. ✘ Lint not run: Windows Application Control blocks Oxlint here |

## Files

Created: `src/features/parking/**` (types, api, hooks, labels, money, time, display, rules, schemas, 11 components,
11 page files, 2 test files), `src/mocks/parkingDb.ts`, `parkingModel.ts`, `parkingSeed.ts`, `parkingSimulator.ts`,
`handlers/parking.ts`, `handlers/parkingPayments.ts`, `parking.contract.test.ts`, `e2e/parking.spec.ts`, four docs.

Changed: `app/router.tsx` (parking routes), `features/auth/guards.tsx` (`RequirePermission`),
`components/layout/navigation.ts`, `Sidebar.tsx`, `GlobalSearch.tsx` (Parking section), `utils/permissions.ts` (V9),
`types/labels.ts`, `features/guards/types.ts` + `schemas.ts` (`VEHICLE_ENTRY`), `features/notifications/api.ts` +
`links.ts`, `components/feedback/statusTone.ts`, `components/charts/TrendChart.tsx` (optional `yAxisWidth`),
`features/dashboard/pages/SocietyDashboardPage.tsx`, `features/societies/pages/SocietyDetailPage.tsx`,
`features/settings/pages/SocietySettingsPage.tsx`, mock `db.ts`, `seed.ts`, `simulator.ts`, `handlers/guards.ts`,
`handlers/notifications.ts`, `handlers/index.ts`, `test/setup.ts` (5 s async wait), `e2e/helpers.ts` (`openFirstRow`
waits for the list instead of checking once), `README.md`.

## Rules applied everywhere

- Amounts are displayed from server `Money`; manual payments send no amount; quotes come from `POST /parking/quotes`.
- Allocated and occupied are shown as separate facts; out-of-service slots are not offered for allocation.
- Every write disables its button while pending (no double submit) and invalidates slot, area, report and list
  queries; 409 messages from the server are shown as they are.
- Revenue cards show the server's confirmed figures only (pending reported separately).
- Mobile numbers are not shown in parking lists (the backend's parking DTOs carry none except visitor parking).
- Mock data is fictional, flagged by the existing "Mock" badge, and compiled out of production builds.
