# SafeGate admin dashboard — Phase 0 audit

Audit date: 2026-11-30 · repo `safegatedashboard` @ `f3ed733` (main, clean) · read-only: no production code changed.

Contract sources read (read-only, no fetch, no checkout) in the sibling repos under `Documents/GitHub/`:

- `mygateappbackend` — local `main` is `60d535e`, **2 commits behind** its fetched `origin/main` (`1e4fb0e`, 2026-11-26).
- `mygateappflutter` — local `main` is `02fd4da`, **7 commits behind** its fetched `origin/main` (`8267647`, 2026-11-26).
  The commits it is behind include `ffe8b3b add sos`, `d3c073e Kid Exit` and `e26d150 All services`.

I read `origin/main` of both through `git show` / `git grep` / `git ls-tree`. The remote-tracking refs come from an
earlier fetch (2026-11-27); I did not fetch again, so anything pushed after that is not covered.
Citations `flutter@origin:path:line` and `backend@origin:path` refer to those refs. Everything else is this repo.

---

## TL;DR

1. **This exact six-phase plan was already run, on 2026-11-27, against a different repo**: `../safegatefrontend`
   (commits `74feb6e` "Phase 0 audit" through `5370c3a` "Phase 6 – maintenance billing admin"). That repo is a
   separate, simpler codebase (React 18, react-router-dom 6, no `src/features/`, no permission layer). Its own Phase 0
   audit opens with "the plan describes a different codebase" (`safegatefrontend/docs/audit-dashboard.md:14`).
   The brief's "current state" matches **this** repo. You should decide which repo is the real admin
   dashboard before any of Phases 2–6 run here, or the same features get built twice.
2. **The mocks are not MSW.** They are a custom axios adapter with a route table (`src/mocks/mockAdapter.ts:57`,
   `src/mocks/http.ts:61-85`). `msw` is not a dependency (`package.json:16-34`).
3. **Baseline lint has 18 warnings, not 5.** The 5 you listed are among them. `npm run lint` exits 0 with warnings,
   so the "0 warnings" gate is not enforced by the script or CI.
4. **None of the five "resident features" has a backend.** No controller or migration exists for any of them
   (`backend@origin`: 25 controllers, migrations V1–V9 only). In the newest Flutter app, SOS, polls, events, gate passes
   and kid exit passes exist on top of a contract marked **"proposed … none of these endpoints are confirmed"**
   (`flutter@origin:docs/API_INTEGRATION.md:1-4`). **Amenity booking and maintenance billing exist nowhere**: not in
   Flutter, not in the backend. This repo's own landing page lists both as "Planned" (`src/features/landing/pages/LandingPage.tsx:73-78`).
5. **The proposed contract gives admins no role in these features.** SOS acknowledge/resolve are guard-only, poll close
   is creator-only, event cancel is organizer-only, and pass lists are "Residents: their flats. Guards: the society".
   An admin screen that acknowledges SOS, closes polls or cancels events needs contract changes, not only new endpoints (§3).
6. **Several of the plan's conventions clash with the code**: there is no shared query-key factory; no optimistic update
   exists anywhere; money is a decimal string, not integer paise; permissions mirror backend migration codes, so new keys
   would be made up; guards cannot sign in to this dashboard. Details in §8.

Baseline (this machine, 8 cores, run 2026-11-30):

| Command | Result |
| --- | --- |
| `npm run lint` | exit 0, **18 warnings**, 0 errors (oxlint 1.93.0) |
| `npm run typecheck` | clean |
| `npm test` | **9 files, 91/91 pass**. 68 s on a quiet run (111 s when other work was running at the same time). Vitest reports `jsdom was created 9 times` |
| `npm run build` | passes (built in 6.3 s after `tsc -b`) |
| Playwright | not run (Phase 0 touches no UI) |

---

## 1. Feature inventory

There are **18** folders under `src/features/`, not ~22. Every route is registered in `src/app/router.tsx`.
"Perm." means a permission code is used for the nav item in `src/components/layout/navigation.ts`. Route-level gating
with `RequirePermission` exists **only for parking** (`src/app/router.tsx:54`). Every other society route only passes
through `RequireSociety` (`src/app/router.tsx:167`).

| Folder | types.ts | api.ts + hooks.ts | Mock handler | Tests | Perm. (nav) | Route |
| --- | --- | --- | --- | --- | --- | --- |
| auth | ✓ | session.ts / services | `handlers/auth.ts` | `auth/auth.test.tsx` | — | `router.tsx:124-125` |
| complaints | ✓ | ✓ / ✓ | `handlers/complaints.ts` | smoke only, 1 test (`pages.test.tsx:130-144`) | `COMPLAINT_MANAGE` (`navigation.ts:334`) | `router.tsx:223-230` |
| dashboard | — | uses reports | `handlers/reports.ts` (`/admin`) | smoke (`pages.test.tsx:22-38`) | `REPORT_VIEW` | `router.tsx:143,171` |
| deliveries | ✓ | ✓ / ✓ | `handlers/gateTraffic.ts` | **none** | `DELIVERY_LOG_VIEW` | `router.tsx:207-214` |
| domestic-help | ✓ | ✓ / ✓ | `handlers/staff.ts` | **none** | `STAFF_VIEW` | `router.tsx:215-222` |
| flats | ✓ | ✓ / ✓ | `handlers/structure.ts` | **none** | `STRUCTURE_MANAGE` (shared with towers) | `router.tsx:173-180` |
| guards | ✓ | ✓ / ✓ | `handlers/guards.ts` | smoke, 1 test (`pages.test.tsx:89`) | `GUARD_MANAGE` | `router.tsx:190-198` |
| landing | — | — | — | **none** | public | `router.tsx:123` |
| notices | ✓ | ✓ / ✓ | `handlers/notices.ts` | smoke, 1 test (`pages.test.tsx:146`) | `NOTICE_MANAGE` | `router.tsx:231-240` |
| notifications | **—** (types in api.ts) | ✓ / ✓ | `handlers/notifications.ts` | **none** | none (account nav) | `router.tsx:136` |
| parking | ✓ | ✓ / ✓ | `handlers/parking.ts` + `parkingPayments.ts` | `parking.test.tsx` (25 tests), `parking-utils.test.ts`, `mocks/parking.contract.test.ts` | 9 `PARKING_*` / `VEHICLE_MANAGE` codes | `router.tsx:52-110` (guarded) |
| reports | ✓ | ✓ / ✓ | `handlers/reports.ts` | **none** | `REPORT_VIEW`, `AUDIT_VIEW` | `router.tsx:161,241,243` |
| residents | ✓ | ✓ / ✓ | `handlers/residents.ts` | smoke, 1 test (`pages.test.tsx:77`) | `RESIDENT_VIEW` | `router.tsx:181-189` |
| settings | — | uses societies | `handlers/societies.ts` | **none** | `SOCIETY_VIEW` | `router.tsx:135,162,244` |
| societies | ✓ | ✓ / ✓ | `handlers/societies.ts` | smoke, 2 tests (`pages.test.tsx:40-75`) | `PLATFORM_SOCIETY_CREATE` | `router.tsx:145-159` |
| towers | ✓ | ✓ / ✓ | `handlers/structure.ts` | **none** | `STRUCTURE_MANAGE` | `router.tsx:172` |
| users | — | uses societies/auth | `handlers/societies.ts`, `auth.ts` | **none** | `PLATFORM_ADMIN_MANAGE`, `SOCIETY_VIEW` | `router.tsx:160,242` |
| visitors | ✓ | ✓ / ✓ | `handlers/gateTraffic.ts` | smoke, 2 tests (`pages.test.tsx:104-128`) | `VISITOR_LOG_VIEW` | `router.tsx:199-206` |

**Corrections to the brief:**

- Tests are not "~9 files for ~22 folders, parking-heavy". There are **9 test files in total** (1,260 lines). Only 3 are
  parking files, but those are 659 of the 1,260 lines. The others are `DataTable.test.tsx`, `auth.test.tsx`,
  `pages.test.tsx`, `contract.test.ts`, `apiClient.test.ts` and `utils.test.ts`.
- **Deliveries and reports have no test at all**, not even a smoke test. Towers, flats, domestic-help, notifications,
  users, settings and landing have none either.

**Gaps:** no route-level permission guard outside parking. `notifications` has no `types.ts`. The one shared smoke file
covers 7 features with 1–2 happy-path tests each, and none of them tests a loading, empty, error or denied state.

## 2. Admin coverage gap

What the resident app actually has, from `flutter@origin` `lib/features/*` and `docs/API_INTEGRATION.md`:

| Your list | Resident side exists? | Backend? | Verdict |
| --- | --- | --- | --- |
| SOS | ✓ `lib/features/alerts/*` (commit `ffe8b3b add sos`) | ✗ | Confirmed gap. Contract is proposed only |
| Polls & events | ✓ `lib/features/polls/*`, `lib/features/events/*` | ✗ | Confirmed gap. Contract is proposed only |
| Gate pass / kid exit pass log | ✓ `lib/features/gate_pass/*`, `lib/features/kid_pass/*` (commit `d3c073e Kid Exit`) | ✗ | Confirmed gap. Contract is proposed only |
| Amenity bookings | **✗**. The only match is the complaint category `AMENITIES` (`flutter@origin:lib/shared/services/reference_data/reference_data.dart:53`) | ✗ | **Not a resident feature.** Would be a new product feature, not an admin counterpart |
| Maintenance billing | **✗** | ✗. `backend@origin:src/main/java/com/mygateapp/maintenance/MaintenanceJobs.java` is about data retention and session clean-up, not billing | **Not a resident feature.** Same as above |

Resident features **missing from your list** that also have no admin screen (all from the proposed contract):

| Feature | Contract | Why an admin needs it |
| --- | --- | --- |
| Society directory contacts | `GET /directory/contacts`, "Society-managed (gate phones, office, committee)" (`flutter@origin:docs/API_INTEGRATION.md:333`) | Someone has to maintain that list. The contract has no write endpoint for it |
| Family members (incl. minors, `appAccess`) | `/flats/{flatId}/family-members` (`:293-296`) | Kid exit passes depend on `minor: true` members. Admin management was already requested in `docs/MISSING_BACKEND_APIS.md:58-62` |
| Pets | `/flats/{flatId}/pets` (`:317-327`) | Optional, read-only per flat |
| Service visits | Visitor invite with `type: SERVICE` and a new `type` filter (`:308-313`) | Only needs the `type` filter on the existing Visitors page (already gap #3 in `docs/MISSING_BACKEND_APIS.md:43`) |

## 3. API contract

**Where it lives.** There is no OpenAPI file and no shared types package in this repo. Types are written by hand from
the backend Java source, and each module cites its source class (e.g. `src/features/complaints/api.ts:68`,
`src/features/notices/schemas.ts:3`). The written contract is in `docs/BACKEND_API_ANALYSIS.md` (conventions at
`:24-40`). The backend serves springdoc at `/v3/api-docs` (`docs/BACKEND_API_ANALYSIS.md:21`), but nothing in this repo
is generated from it. Known gaps are in `docs/MISSING_BACKEND_APIS.md` and `docs/MISSING_PARKING_BACKEND_APIS.md`.
For the five areas, the only written contract is Flutter's proposal (`flutter@origin:docs/API_INTEGRATION.md`).

| Area | Proposed endpoints (Flutter) | Exist in backend? | What an admin screen additionally needs |
| --- | --- | --- | --- |
| SOS | `GET /emergency-alerts?active=&page=&size=`, `GET /{id}`, `POST`, `POST /{id}/acknowledge \| respond \| resolve \| cancel` (`:466-472`) | ✗ | Acknowledge/respond/resolve are **guard-only** (`:469-471`). Resolve takes an optional `{ note? }` (`:471`), but the plan wants it required. Admin read scope isn't defined (list is "Residents: their flats. Guards: the whole society", `:466`). Statuses are `RAISED → ACKNOWLEDGED → RESPONDING → RESOLVED \| CANCELLED` (`:461-462`). There is no "resident phone" field: `raisedBy.mobile` exists (`:453`) |
| Polls | `GET /polls?scope=OPEN\|CLOSED`, `GET /{id}`, `POST`, `POST /{id}/vote`, `POST /{id}/close` (`:354-358`) | ✗ | Close is **"Creator only (403)"** (`:358`) and polls are **"Residents only"** (`:360`). An admin close-early needs a new rule. Scope is only OPEN/CLOSED, with no "upcoming" |
| Events | `GET /events?scope=UPCOMING\|PAST`, `GET /{id}`, `POST`, `PUT /{id}/rsvp`, `POST /{id}/cancel` (`:375-379`) | ✗ | Cancel is **"Organizer only (403)"** with **no body**, so there's no reason field (`:379`). Response has `goingCount` only, with no per-RSVP list (`:368`). "Residents only" (`:381`) |
| Gate passes | `GET /gate-passes?scope=CURRENT\|PAST&page=&size=`, `GET /{id}`, `GET /verify?code=`, `POST`, cancel / allow-exit / reject (`:404-410`) | ✗ | Admin read access. Filters (date range, flat, status, purpose) **don't exist**: only `scope` and pagination |
| Kid exit passes | `GET /kid-exit-passes?scope=CURRENT\|PAST&page=&size=`, `GET /{id}`, `POST`, cancel / exit / return (`:436-441`) | ✗ | Same as gate passes |
| Amenities | none | ✗ | Everything: a full contract has to be designed |
| Maintenance billing | none | ✗ | Everything: a full contract has to be designed |

## 4. Conventions to copy

### React Query

- **Key factory**: none shared. Each feature exports its own `xKeys` object shaped
  `[feature, societyId, 'list' | 'detail', …]`, e.g. `src/features/complaints/hooks.ts:6-10`. There are 13 such objects
  (`grep "Keys = {"`). Parking uses a `scope(...)` variant (`src/features/parking/hooks.ts:49`, used at `:140`).
- **Defaults**: `staleTime 30 s`, `gcTime 5 min`, `refetchOnWindowFocus`, and retry up to 2 except on 4xx / cancel.
  Mutations don't retry (`src/services/queryClient.ts:4-27`). Polling intervals live in `POLL`
  (`src/services/queryClient.ts:30-34`), e.g. `refetchInterval: POLL.visitors` (`src/features/deliveries/hooks.ts:19`).
  React Query v5 already pauses `refetchInterval` while the tab is hidden (`refetchIntervalInBackground` defaults to
  false), so "pause when hidden" comes for free.
- **Society scoping**: `enabled: !!societyId` plus `societyId` in the key (`src/features/complaints/hooks.ts:13-19`).
- **Errors + toast**: per call site, `mutate(body, { onSuccess: () => toast.success(…), onError: (e) => toast.error(errorMessage(e)) })`
  (`src/features/complaints/components/AssignmentCard.tsx:51`). Forms map server field errors with `applyServerErrors`
  (`src/features/domestic-help/components/StaffFormDialog.tsx:45`, helper `src/components/forms/serverErrors.ts:10`).
  Query errors render `<ErrorState error onRetry>` (`src/components/feedback/States.tsx:37`).
- **Invalidation**: a per-feature `useInvalidateX()` that also invalidates `['dashboard']` and `['reports']`
  (`src/features/complaints/hooks.ts:31-38`).
- **Optimistic updates: none exist.** There's no `onMutate` / `setQueryData` / `cancelQueries` anywhere in `src`. Phases
  2–3 would add the first one, so there's nothing to copy.

### Mocks (not MSW)

- **Transport**: `setApiAdapter(mockAdapter)` swaps the axios adapter (`src/test/utils.tsx:29`). The adapter matches
  `route(method, path, handler)` entries (`src/mocks/http.ts:61-73`) and serialises `MockHttpError` into the backend
  error body (`src/mocks/mockAdapter.ts:73-76`).
- **Registration**: a side-effect import per handler file in `src/mocks/handlers/index.ts:2-14`.
- **Helpers**: `fail.*`, `pageParams`, `paginate`, `applySort`, `matchesQuery`, `bodyOf` (`src/mocks/http.ts:36-136`).
  Access checks via `adminContext` / `inScope` in `src/mocks/context.ts`.
- **Seed shape**: one `MockDb` object (`src/mocks/db.ts`), built by `createSeed(now)` (`src/mocks/seed.ts:52`), with a
  deterministic PRNG (`src/mocks/prng.ts`) and a version check (`src/mocks/store.ts:17`). **A per-feature seed module
  already exists as precedent**: `seedParking(db, now)` in `src/mocks/parkingSeed.ts:39`, called from
  `src/mocks/seed.ts:911`, with its state typed in `src/mocks/parkingDb.ts` and attached as `MockDb.parking`
  (`src/mocks/db.ts:313-314`). New features should copy this.
- **Time-driven behaviour**: `simulate(db, now)` runs on every mock request (`src/mocks/mockAdapter.ts:60`,
  `src/mocks/simulator.ts:30`), and parking adds `simulateParking`. An "inject a new SOS alert after N seconds" scenario
  fits here, and fake timers can drive it.
- **Per-test scenarios**: there is no scenario switch. Tests either (a) mutate the `db` returned by `setupMockApi()`,
  (b) pick a society with no data (`src/features/parking/parking.test.tsx:449-458`, SILVEROAK), or (c) stub an API
  method: `vi.spyOn(parkingApi, 'slots').mockRejectedValue(new ApiError({ kind: 'server', status: 500 }))`
  (`src/features/parking/parking.test.tsx:443`).

### "Contract test" in this repo

These tests check that the **mock enforces the backend's rules**, using the real API modules and the mock adapter.
They don't check a schema. The shape (`src/mocks/contract.test.ts:1-28`, `src/mocks/parking.contract.test.ts`):

```ts
// The mock must enforce the same access rules as the backend (AccessService), otherwise mock mode
// would hide authorization bugs. These tests use the mock API through the real API client.
let db: MockDb
beforeEach(() => { db = setupMockApi() })

describe('tenant isolation (mock mirrors the backend)', () => {
  it('reports another society's record as not found', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    const greenwoodResident = db.residencies.find((r) => r.societyId === greenwood().id)!
    await expect(residentsApi.get(greenwoodResident.id)).rejects.toMatchObject({ status: 404, code: 'RESIDENT_NOT_FOUND' })
  })
})
```

The standard sections are tenant isolation, role refusals (403), state conflicts (409), and seed integrity.

### Routing + nav

- Routes: lazy `page(loader, exportName, crumb)` (`src/app/router.tsx:14-19`). Feature subtrees sit under `/society`
  behind `RequireSociety`, and parking has its own `RouteObject` behind `RequirePermission` (`src/app/router.tsx:52-110`).
  A new feature should copy the parking subtree shape.
- Nav: `NavSection`s in `src/components/layout/navigation.ts:305-362`. Each item carries `permission`, `matches` and
  `keywords`. The `id` union is `'platform' | 'society' | 'parking'` (`:306`), so a new section needs a new id.

### `utils/permissions.ts`

- Roles: `SUPER_ADMIN`, `SOCIETY_ADMIN`, `RESIDENT`, `GUARD` (`src/utils/permissions.ts:53-95`). Codes are **copied from
  backend migrations V8/V9** (`:3-9`), and the file says it is "never an authorization boundary" (`:7-8`).
- **Only super admins and active society admins can use the dashboard** (`canUseDashboard`, `:107-110`). Guards can't.
- `permissionsFor` grants society admins the **whole** `SOCIETY_ADMIN_PERMISSIONS` set (`:121-123`). There is no
  finer-grained admin role, so for any signed-in admin with a society selected, `can(X)` is always true.
- Route gate: `<RequirePermission permission="…" />` (`src/features/auth/guards.tsx:34-38`). Action gate:
  `const { can } = useAccess(); can('PARKING_ALLOCATION_MANAGE')` (`src/hooks/useAccess.ts:10-25`,
  `src/features/parking/pages/RequestPages.tsx:90,95`). The complaints, notices and visitors pages call `can()` **nowhere**.

### Shared UI

| Need | Exists | Where |
| --- | --- | --- |
| DataTable | ✓ (TanStack Table v9) | `src/components/tables/DataTable.tsx:51`, column helper `columns.ts:18` |
| Filter bar | ✓ `TableToolbar`, `SearchInput`, `FilterSelect` | `src/components/tables/TableToolbar.tsx:8,54,82` |
| URL list state | ✓ `useListParams` (page/size/sort/q/filters in URL) | `src/hooks/useListParams.ts:28` |
| Pagination | ✓ | `src/components/tables/Pagination.tsx:8` |
| Empty / error / skeleton / not available | ✓ | `src/components/feedback/States.tsx:8,37,78,115,132` |
| Status badge | ✓ `StatusBadge` + `statusTone()` | `src/components/feedback/StatusBadge.tsx:5`, `statusTone.ts:57` |
| Confirm dialog (with required reason) | ✓ `reasonLabel`, `reasonRequired` | `src/components/feedback/ConfirmDialog.tsx:14-16` |
| Drawer | ✓ `SheetContent` (right/left) | `src/components/ui/dialog.tsx:70` |
| Tabs | ✓ | `src/components/ui/tabs.tsx` |
| Date range filter | ✓, but inside the reports feature | `src/features/reports/components/DateRangeFilter.tsx`, `dateRange.ts` |
| Currency formatter | ✓, but inside the parking feature | `src/features/parking/money.ts:22` (`formatMoney`) |
| Detail list, timeline | ✓ | `src/components/feedback/DetailList.tsx:11`, `Timeline.tsx:16` |
| Form stack | react-hook-form + zod + `@hookform/resolvers` | `package.json:17,29,32`. Example: `src/features/notices/schemas.ts:4-15`, `FormField.tsx:20` |
| "Fetch all pages" helper | ✗ no shared one. Parking has an inline loop | `src/features/parking/hooks.ts:137-157` |

### `utils/csv.ts`

`toCsv<T>(rows, columns)` and `downloadCsv<T>(filename, rows, columns)` with `CsvColumn<T> = { header, value(row) }`.
Neutralises formula injection, adds a UTF-8 BOM, and appends `.csv` (`src/utils/csv.ts:1-32`). **Current convention: every
list exports only the loaded page** (`downloadCsv('complaints', complaints.data?.content ?? [], …)` at
`src/features/complaints/pages/ComplaintsPage.tsx:88`, and 11 more call sites). This is documented as a known limit in
`docs/MISSING_BACKEND_APIS.md:101-104`. Filenames are kebab-case nouns, sometimes with a view or date range
(`parking-report-${from}-to-${to}`, `src/features/parking/pages/ParkingReportsPage.tsx:145`).

### Theme / design tokens

Tailwind v4 `@theme inline` maps CSS variables (`src/styles/index.css:9-49`): surface, primary, accent and
success/warning/danger with `-soft` variants, plus sidebar and chart tokens. Dark mode is a `.dark` class (`:3`, `:110`),
and there's a global `prefers-reduced-motion` block (`:213`). Badge tones come from CVA (`src/components/ui/badge.tsx:8-22`).

## 5. Test infra

`vitest.config.ts:15-26`: `environment: 'jsdom'`, `setupFiles: ['./src/test/setup.ts']`, `globals: false`,
`restoreMocks`, `testTimeout 15 s`. **No `pool` set**, so Vitest 5.1 uses its default `forks` pool with
`isolate: true`. Tests are launched through `scripts/vitest.mjs`, which upper-cases the Windows drive letter
(`scripts/vitest.mjs:1-10`).

**Why jsdom is created 9 times:** with `isolate: true`, each test **file** runs in a fresh module graph and a fresh
environment. There are 9 test files, so there are 9 jsdom instances. Environment setup is 40% of tracked time
(Vitest: "185.87s total, 40% of tracked time"). Every file also re-imports React, Radix, Recharts and the full mock
seed (`import` 21–23%).

**Config options and their trade-offs:**

| Option | jsdom instances | Risk here |
| --- | --- | --- |
| `pool: 'vmThreads'` (Vitest's own suggestion) | one per worker (≤ 8 on this machine), not 1 | Keeps per-file isolation through VM contexts. Known to use a lot of memory, and this machine has 8 GB |
| `isolate: false` | one per worker | Module singletons are shared across files: `src/mocks/store.ts:8` (`db`), `src/services/apiClient.ts:46,54,73`, the zustand stores, `tokenStore`, and the route table in `src/mocks/http.ts:59`. `setupMockApi()` resets most of these per test (`src/test/utils.tsx:26-34`), so this is probably safe, but it has to be verified |
| `isolate: false` + `maxWorkers: 1` | **exactly 1** | Serial, so it will likely be slower overall |

Literally "a single environment" means running serially. The realistic fix is **one environment per worker**. I
can't promise the < 25 s target: the `tests` slice alone was 29% of a 68 s run, and the parking page tests are slow
on their own (that's why `asyncUtilTimeout` was raised to 5 s in `src/test/setup.ts:7`). I'll measure both options in
Phase 1 and report them.

## 6. Large files: proposed split boundaries (not executed)

**`src/mocks/handlers/parking.ts` (1,149 lines).** It already has section banners. Split into `handlers/parking/`:

| New file | Lines today | Content |
| --- | --- | --- |
| `shared.ts` | 1–103 | imports, `enumValue`, `instant`, `requireFlat`, `notFound`, constants |
| `settings.ts` | 104–193 | society parking settings |
| `inventory.ts` | 194–438 | areas + slots + availability (~245) |
| `vehicles.ts` | 439–645 | vehicles (~207) |
| `allocations.ts` | 646–964 | allocations + permits (~319) |
| `requests.ts` | 965–1080 | resident + visitor parking requests |
| `sessions.ts` | 1081–1149 | sessions & gate (read-only for admins) |
| `index.ts` | — | side-effect imports, keeping `handlers/index.ts:13` unchanged |

Route registration order matters (`matchRoute` returns the first match, `src/mocks/http.ts:76-85`), so the index has to
keep today's order.

**`src/mocks/seed.ts` (921 lines).** `createSeed` is one 866-line function (`:52-917`) with section banners. Split it
the way parking already is: `seed/index.ts` keeps `createSeed` as an orchestrator, and the sections move to
`seedPlatform` (people, societies, admins: `:147-228`), `seedStructure` (`:229-294`), `seedResidents` (`:295-390`),
`seedGuards` (`:391-464`), `seedGateTraffic` (visitors + deliveries: `:465-712`, still ~250 lines), `seedStaff`
(`:713-767`), and `seedComplaintsNotices` (`:768-909`). The local helpers (`:113-146`) become a `SeedContext { rnd, now, … }`
that each function takes. Risk: the PRNG call order changes the generated data, which could break tests that rely on
specific seed rows. Keep the call order identical.

**`src/features/landing/pages/LandingPage.tsx` (567 lines).** Move the data (`DAY`, `MANAGE`, `TRUST`, `NEXT`, `PLANS`,
`FAQ`, `LAYOUTS`: `:49-112`) to `landing/content.ts`, the icons (`:15-47`) to `components/Icons.tsx`, `ParkingMap`
(`:114-153`) and `DemoForm` (`:155-228`) to their own files, and the long sections (`hero :274`, `gate :342-415`,
`parking :416`, `pricing :497`, `faq :524`) to `components/sections/*.tsx`. Page shell stays ~120 lines.

## 7. Auth

The comment in `src/services/tokenStore.ts:1-10` **matches the code**: the access token is only in a module variable
(`:13-14`), and the refresh token is in `sessionStorage` under `mg.rt` (`:11,18,33,38`), never in `localStorage`. One
nuance: the comment says it is "cleared … when refresh fails". In fact it is cleared only when refresh returns a
**4xx**, not on network or 5xx errors (`src/services/apiClient.ts:94-98`). That is intentional, and the call site says
so. Other `localStorage` use is the society selection and the theme (`src/store/societyStore.ts:26`,
`src/store/uiStore.ts:27,39`), and neither is a credential. Out of scope, so I left it alone.

## 8. Conflicts with the plan, stated plainly

| # | Plan says | Reality | Recommendation |
| --- | --- | --- | --- |
| C1 | Build Phases 2–6 here | Already built (mock-first) in `../safegatefrontend` on 2026-11-27 | **Decide which repo is the product.** If it's this one, treat safegatefrontend's contract proposals (`safegatefrontend/docs/contracts/`) as input, not as code to port: that stack is different |
| C2 | MSW, "registered the existing way" | Custom axios-adapter mock (`src/mocks/http.ts`). No MSW | Use `route()` + `handlers/index.ts`. Don't add MSW |
| C3 | 5 lint warnings | 18 (list below). `npm run lint` passes with warnings | Fix all 18 in Phase 1. Add `--deny-warnings` to the lint script **only if you approve**, because it changes CI behaviour (`.github/workflows/ci.yml:38`) |
| C4 | "Every resident-facing feature gets an admin counterpart": amenities, billing | Neither exists on the resident side or in the backend. Your own landing page says "Planned" | Phases 5–6 are **new product design**: data model, resident flow and admin flow all designed in the dashboard first. That's the biggest risk of building the wrong thing. I suggest deferring them, or making each start with a contract review |
| C5 | Admin acknowledges/resolves SOS, closes polls, cancels events with a reason | The proposed contract makes those guard-/creator-/organizer-only, and event cancel has no reason field | Build these as mock-first **admin endpoint proposals** (e.g. `POST /admin/emergency-alerts/{id}/acknowledge`) and list them as contract changes, not just missing endpoints. Resolve note: required in the UI, optional in the contract. I'd keep it required in the UI only |
| C6 | Polls filter "upcoming" | Poll scopes are only OPEN/CLOSED. "Upcoming/past" applies to events only | Use active/closed for polls and upcoming/past for events |
| C7 | Gate pass filters (date range, flat, status, type) server-side "if the contract supports it" | It doesn't: only `scope` + `page/size` | Client-side filtering over all pages (copy `useAllSlots`, `src/features/parking/hooks.ts:137-157`), with a visible "filtered in the browser" note and a proposed query param list |
| C8 | Money as integer paise | Backend money is `{ amount: "70.80", currency: "INR" }` decimal strings (`src/features/parking/types.ts:44-47`, `src/mocks/parking.contract.test.ts:62`). The dashboard does no arithmetic on it (`src/features/parking/money.ts:18-21`) | For billing I recommend **matching the existing Money DTO** for consistency, with the integer-paise rule applied to any client-side arithmetic, or else changing the convention for billing only on purpose. Promote `formatMoney` to `src/utils/money.ts` as the one shared formatter |
| C9 | "Use the repo's existing query-key factory" | No shared factory, only per-feature `xKeys` | Copy the per-feature shape `[feature, societyId, kind, params]` |
| C10 | "Copy the optimistic update pattern" | None exists | Phase 2 introduces the first one (`onMutate` → `cancelQueries` + `setQueryData`, rollback in `onError`). It becomes the pattern |
| C11 | Add new permission keys to `permissions.ts` | Codes mirror backend migrations (`src/utils/permissions.ts:3-9`), and society admins get all of them | New codes like `EMERGENCY_ALERT_VIEW` would be **made up** until the backend adds them. I'd add them under a clearly marked "proposed (not in V8/V9)" block |
| C12 | Page tests with "one permission-denied case" for complaints / notices / visitors | Those routes have no `RequirePermission` and the pages never call `can()`. Any admin with a society has every permission | A real denied case without changing behaviour is either a **backend 403 rendered as ErrorState** (via `vi.spyOn`), or a cross-society 404. Adding `RequirePermission` to those routes is a behaviour change, so tell me if you want it |
| C13 | Dashboard is the "admin / guard-in-office surface" | Guards can't sign in (`src/utils/permissions.ts:107-110`) | Fine for Phases 2–6 as long as admins are the users. Guard access would be an auth-flow change, which is out of scope |
| C14 | "Single jsdom environment", < 25 s | Exactly 1 means serial. One per worker is the real option | See §5 |
| C15 | Playwright "live test tagged/skipped" | Live tests live in `e2e-live/*.live.ts` with their own config (`e2e-live/playwright.config.ts:6`), not in CI | Put the SOS live test at `e2e-live/sos.live.ts`. It's excluded from CI by location, so no skip tag is needed |
| C16 | Brief's file paths `parking/.../InventoryDialogs.tsx:210` etc. | Correct: `src/features/parking/components/InventoryDialogs.tsx:210`, `VehicleDialogs.tsx:47,132`, `pages/RequestPages.tsx:102` | — |
| C17 | "No `any`" | Existing `Columns<T>` uses `any` with a justified disable (`src/components/tables/columns.ts:22-24`) | Keep it. New code uses `Columns<T>` without adding more |

### The 18 lint warnings

| File:line | Rule | In your list? |
| --- | --- | --- |
| `parking/components/InventoryDialogs.tsx:34`, `:140`, `:209` | set-state-in-effect | no |
| `parking/components/InventoryDialogs.tsx:141`, `:210` | exhaustive-deps | `:210` yes |
| `parking/components/VehicleDialogs.tsx:47`, `:132` | set-state-in-effect | yes |
| `parking/components/RateDialogs.tsx:36`, `:165` | set-state-in-effect | no |
| `parking/components/PaymentDialogs.tsx:90` | set-state-in-effect | no |
| `parking/components/AllocationDialogs.tsx:57`, `:312` | set-state-in-effect | no |
| `parking/components/ReceiptDocument.tsx:15`, `:17`, `:21`, `:32` | jsx-key (JSX inside `[label, node]` tuples) | no |
| `parking/pages/RequestPages.tsx:102:114`, `:102:199` | purity (`Date.now()` in render) | yes |

All 9 set-state-in-effect sites follow one pattern: "when the dialog opens, clear `alert` and `form.reset(...)`"
(e.g. `InventoryDialogs.tsx:32-38`). One fix covers them all: either mount the dialog body with `key` so it resets, or
reset in the open handler. The two exhaustive-deps warnings are the same effects, and the comment at
`InventoryDialogs.tsx:212` explains why the deps were left out. The jsx-key warnings are about static tuples, so
adding keys to those elements has no visible effect.

---

## Backend endpoints that would be required (summary, for the record)

SOS, polls, events, gate passes and kid passes: everything in §3, **plus admin read scope and the admin actions in C5**.
Amenities and billing: complete new contracts. I'll write each one out with request/response shapes in the phase that needs it.

## Decisions I need before Phase 1

1. **C1**: is `safegatedashboard` the repo to build in, given `safegatefrontend` already has Phases 0–6?
2. **C3**: fix all 18 warnings (not 5)? Add `--deny-warnings` to the lint script?
3. **C12**: is a backend-403 ErrorState test an acceptable "permission-denied case", or do you want `RequirePermission` added to the complaints, notices and visitors routes?
4. **C4 / C8**: keep Phases 5–6 as planned (dashboard-first product design), defer them, or start each with a contract review? For billing money: the existing decimal-string `Money` DTO, or integer paise?
5. **§6**: do you want a split phase for the large files (separately approved)?
