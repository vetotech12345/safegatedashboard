# MyGateApp Admin — Phase 1-

React admin dashboard for MyGateApp: platform administrators manage societies and their administrators; society
administrators run towers and flats, residents, guards and gates, and follow visitors, deliveries, domestic staff,
complaints and notices. The **vehicles & parking** extension adds parking settings, vehicle registration and approval,
areas and slots (with a slot layout), allocations and permits, resident and visitor parking requests, society/common
parking, entry/exit monitoring, paid parking and rate plans, payments and receipts, and parking reports. Residents and
guards use the Flutter mobile app; all three talk to the same Spring Boot API.

| | |
| --- | --- |
| Stack | React 19 · TypeScript 7 · Vite 8 · Tailwind CSS 4 · React Router 8 · TanStack Query 5 · TanStack Table 9 · Axios · Zustand · React Hook Form + Zod · Recharts · Radix UI · Sonner · Lucide |
| Backend | `C:\mygateappbackend\mygateapp-backend` (Spring Boot 4.1, `/api/v1`) — read, not modified |
| Mobile app | `C:\Users\hp\Desktop\mygateapp` (Flutter) — read, not modified |
| Integration docs | [docs/BACKEND_API_ANALYSIS.md](docs/BACKEND_API_ANALYSIS.md) · [docs/FLUTTER_FEATURE_ANALYSIS.md](docs/FLUTTER_FEATURE_ANALYSIS.md) · [docs/ADMIN_API_MAPPING.md](docs/ADMIN_API_MAPPING.md) · [docs/MISSING_BACKEND_APIS.md](docs/MISSING_BACKEND_APIS.md) |
| Parking docs | [docs/SOCIETY_PARKING_REACT_ANALYSIS.md](docs/SOCIETY_PARKING_REACT_ANALYSIS.md) · [docs/SOCIETY_PARKING_ADMIN_API_MAPPING.md](docs/SOCIETY_PARKING_ADMIN_API_MAPPING.md) · [docs/MISSING_PARKING_BACKEND_APIS.md](docs/MISSING_PARKING_BACKEND_APIS.md) · [docs/SOCIETY_PARKING_IMPLEMENTATION_PLAN.md](docs/SOCIETY_PARKING_IMPLEMENTATION_PLAN.md) |

## Quick start

Requirements: Node 20+ (developed on Node 24).

```bash
npm install
npm run dev            # http://localhost:5173 — talks to the backend on :8080 (start it first)
```

`.env.development` points at the live backend (`http://localhost:8080/api/v1`, dev profile with demo data). To run
without a backend, put `VITE_USE_MOCK=true` in `.env.development.local`: every API call is then answered in the browser
with fictional sample data and a "Mock" badge is shown in the header. Sample changes survive a reload in the same tab;
**My profile → Security → Reset demo data** starts over.

### Demo accounts (backend dev profile and mock mode; OTP `123456`)

| Mobile | Account |
| --- | --- |
| 9876500000 | Super admin (platform) — same number as the backend `dev` seed |
| 9876500100 | Society admin, Greenwood Residency — same number as the backend `dev` seed |
| 9876500101 | Society admin of Greenwood and Lakeview (society switcher) — mock only |
| 9876500200 | Society admin, Lakeview Towers — mock only |
| 9876543210 | Resident — shows how non-admins are turned away |

Parking sample data: Greenwood Residency has a full inventory (7 areas, 130 slots, about 60 vehicles, allocations,
permits, pending vehicle approvals and requests, 3 weeks of gate movements, paid sessions, payments and receipts,
including a refund, a waiver, a failed card payment and a pending bank transfer). Lakeview Towers has a small set;
the other societies have none (empty states). In mock mode a simulated guard records a vehicle entry or exit about
every 30–60 seconds.

### Against the real backend

1. Start the backend with its `dev` profile (see its README). Its dev CORS settings allow `http://localhost:5173`.
2. Create `.env.development.local`:
   ```env
   VITE_USE_MOCK=false
   VITE_API_BASE_URL=http://localhost:8080/api/v1
   ```
3. `npm run dev`, sign in as `9876500100` (society admin) or `9876500000` (super admin), OTP `123456`.

The backend limits OTP requests to one per 30 seconds and five per hour per number.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:8080/api/v1` | Spring Boot API including `/api/v1` |
| `VITE_USE_MOCK` | `false` (`true` in `.env.development`) | In-browser mock API. **Ignored in production builds** |
| `VITE_SHOW_DEMO_ACCOUNTS` | `true` | Demo-number hints on the login page (mock mode only) |
| `VITE_MOCK_LATENCY_MS` | `350` | Simulated latency in mock mode |
| `VITE_ERROR_REPORTING_DSN` | empty | Turns on the error-reporting hook in `src/services/errorReporting.ts` |

Mock mode cannot reach production: `vite build` runs in mode `production`, where the mock adapter, mock data and demo
accounts are compiled out (checked: the built bundle contains no mock code).

## Scripts

| Script | |
| --- | --- |
| `npm run dev` | Dev server (mock mode by default) |
| `npm run build` | Typecheck + production build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | Oxlint (the linter this Vite template ships with; ESLint-compatible rules incl. React hooks). If Windows reports "An Application Control policy has blocked this file", Smart App Control / WDAC is blocking Oxlint's native binary; allow it or lint in CI |
| `npm test` | Vitest unit and component tests |
| `npm run test:e2e` | Playwright end-to-end tests (desktop + phone viewports) |

## How it works

```
src/
  app/          App, providers, router (lazy pages), error pages
  components/   ui/ (Radix-based primitives) · layout/ (shell, sidebar, header, society switcher, search)
                tables/ (TanStack Table v9 DataTable, pagination, toolbar) · forms/ · charts/ · feedback/
  features/     one folder per module: api.ts (HTTP), hooks.ts (TanStack Query), types.ts (backend DTOs),
                schemas.ts (Zod), components/, pages/
  services/     apiClient (Axios), apiError, authService, tokenStore, queryClient, errorReporting
  mocks/        DEVELOPMENT ONLY: in-browser mock of the Spring Boot API (seed data, handlers, simulator)
  store/        Zustand: auth status, selected society, UI preferences
  hooks/ utils/ types/
```

- **One API layer.** Feature code calls the real paths with the backend's DTO names. Mock mode swaps only the Axios
  transport (`src/mocks/mockAdapter.ts`), so pages never know which one they talk to. The mock enforces the same
  rules as the backend (society scoping, 403 vs 404, state transitions, validation messages).
- **Authentication.** Mobile number + OTP, exactly as the backend implements it (no passwords exist). The access token
  lives in memory only; the rotating refresh token is kept in `sessionStorage` so a reload in the same tab restores
  the session, and is cleared on tab close, sign-out and failed refresh. Concurrent 401s share one refresh call (the
  backend revokes the session if an old refresh token is reused). A failed refresh shows a "session expired" dialog.
- **Who may sign in.** Decided from `/users/me` `roles[]` and `memberships[]` (super admin or active society admin).
  Residents and guards are signed out again with a message to use the mobile app.
- **Society context.** The selected society is sent as `X-Society-Id`. It is a UI preference: it is re-checked against
  the memberships at sign-in, every query key includes it, and the backend validates it on every call.
- **Authorization.** Navigation and buttons follow a copy of the backend role grants (migration V8), but only to hide
  what cannot be used. The backend decides every request; 401/403/404 responses are handled explicitly.
- **Read-only gate traffic.** Visitor and delivery approvals belong to residents, entry/exit to guards. The dashboard
  shows approval and movement status separately and has no way to bypass the resident decision (the backend refuses it
  too — verified live).
- **Live data.** The backend has no WebSocket/SSE, so visitor and delivery views poll every 15 s, the dashboard every
  30 s, notifications every 60 s.
- **Privacy.** Mobile numbers are masked in lists and shown in full only on detail pages; global search hands the text
  to the authorised list pages instead of listing personal data in a dropdown.
- **Parking (`src/features/parking`).** Same API layer and patterns, routes under `/society/parking/*` (one lazy chunk
  per page group, guarded by `PARKING_VIEW`) and a grouped **Parking** section in the sidebar. Every amount — quotes,
  session charges, payments, receipts, revenue — comes from the server as `{amount, currency}` and is only formatted
  (₹ for INR); office payments send no amount. Slots show allocation and physical occupancy as separate facts; the
  layout grid is schematic (the backend stores no coordinates). Pickers reload availability every time they open and
  409 conflicts (`ALLOCATION_CONFLICT`, `SLOT_OUT_OF_SERVICE`, …) are shown inside the dialog. Gate actions (verify,
  entry, exit, gate payment) belong to guards; admins can only cancel a wrong entry. Live views poll every 15–30 s.

## Integration status (verified 12 Nov 2026 against the local `dev` backend)

Every feature module has been exercised against the running backend, reads and writes.

| Check | Result |
| --- | --- |
| Every page, society admin (25 pages) and super admin (9 pages), in a real browser against the live API | No console errors, no failed requests, no crashes |
| Response shapes of 40 GET endpoints, live API vs. mock | Same fields and types (only data-dependent null/value differences) |
| Guard registers visitor → resident approves → guard records entry and exit → admin sees each state | 28 / 28 live checks passed, including: admin cannot approve visitors (403), duplicate entry 409, invalid complaint transition 409, draft notices hidden from residents until published, unknown `X-Society-Id` 403, unknown id 404 |
| Writes through the dashboard's own API modules (society admin) | 32 / 32: society details and settings, towers, flats (duplicate → 409, bulk create skips existing), flat status, resident add / edit / transfer / move-out, guard edit and reassignment, gates, staff edit, **staff photo upload** (signed URL opens without a token), **notice attachment upload**, notification preferences, profile, **token refresh rotation** and **refresh-token reuse detection** |
| Writes as super admin | 9 / 9: no-society context error, society search, platform-wide audit log, platform settings, subscription plan, admins list, account deactivate / reactivate, duplicate society code → field error |
| Found and fixed during live testing | `GET /flats` returns `occupants: null` (only flat details include occupants). Occupancy in lists now comes from the active-resident list; the mock now behaves the same way |

Records the live checks left in the local dev database: one visitor ("Integration Check", A-1204, exited), one
complaint (closed), one courier delivery (completed), one resident "Check Resident Two" (moved out; kept as
occupancy history of A-1401 / A-1402), one inactive gate "Integration Check Gate", a second identical gate assignment
for Ramesh Yadav, and a test-pattern photo on one staff member. Everything else was changed and restored; test notices
were deleted.

Not verified live: creating a society or assigning a new society admin (the backend cannot delete these, so they were
only tested against the mock), and isolation between two real societies (the dev database has one; covered by mock
tests and the backend's own `CrossSocietyIsolationIT`).

### Vehicles & parking — mock-tested only (13–14 Nov 2026)

The parking screens call the real V9 paths and DTOs (read from the Java controllers and records), but they have
**not been run against a live backend**: it was not running, and it was not started because start-up runs Flyway
migrations. Everything was exercised against the in-browser mock, which implements the admin-facing parking endpoints
with the backend's status codes, error codes and main rules. Before relying on it, run the checks in
[docs/SOCIETY_PARKING_ADMIN_API_MAPPING.md](docs/SOCIETY_PARKING_ADMIN_API_MAPPING.md) against the `dev` backend
(note: its dev seeder creates no parking data — create areas, slots and rates first).

Backend gaps are listed in [docs/MISSING_BACKEND_APIS.md](docs/MISSING_BACKEND_APIS.md); the UI says
"not available" instead of inventing data for them.

## Testing

```bash
npm test               # 91 unit + component tests (Vitest, Testing Library)
npm run test:e2e       # 16 end-to-end tests × desktop and phone = 32 runs (Playwright; first run: npx playwright install chromium)
```

- Unit and component tests use **controlled fakes**: a fake Axios transport for the API client, and the mock API for
  pages. They do not prove the live backend works — that was checked separately (above).
- Covered: login validation, OTP errors, resident sign-in blocked, role-based routing, stored-society tampering,
  token refresh (single flight, expiry, network errors), API error mapping, tenant isolation in the mock, dashboards,
  society creation (incl. duplicate code from the server), resident approval, guard registration, visitor status
  rendering, complaint workflow, notice publishing, table loading / empty / error states, pagination, sorting, search
  debounce, responsive navigation and horizontal overflow.
- Parking (`src/features/parking/*.test.*`, `src/mocks/parking.contract.test.ts`, `e2e/parking.spec.ts`): permissions
  and the parking route guard, cross-society 404/403, parking settings (validation, confirm, save), vehicle
  registration (server field errors) and approval, area and slot creation (duplicates, bulk), allocation and the 409
  conflict path, visitor-request approval and rejection, rate creation and a server fee quote (₹30/h, 2 h 5 min →
  ₹70.80), payment status rendering, office payments without a client amount, guards/residents refused, report date
  filter, entry/exit overstay view, API failure and empty states, sidebar grouping, dashboard regression; every parking
  page in a real browser on desktop and phone without console errors or sideways scrolling.
- `npm test` goes through `scripts/vitest.mjs`, which starts Vitest from a `C:\` path. On Windows, a lower-case `c:\`
  working directory (common in VS Code terminals) otherwise makes every test fail with "failed to find the current
  suite".

## Deployment

Production runs on the shared Hostinger VPS as a Docker container behind the host nginx (same pipeline as the other
stacks on that server). Every push to `main` runs the checks, builds `docker.io/<DOCKERHUB_USERNAME>/safegate-admin:<git-sha>`
and rolls it out to `/opt/safegate-admin` (loopback port 5180) with an automatic rollback if it does not turn healthy.

- `Dockerfile` bakes `VITE_API_BASE_URL` into the bundle at build time and fails the build if the bundle lacks it or still
  points at `localhost:8080`. Never put secrets in `VITE_*` variables: they end up in the browser bundle.
- `deploy/docker-compose.hostinger.yml`, `deploy/deploy-hostinger.sh`, `deploy/hostinger.compose.env.example`: the
  VPS side. The host nginx vhost (HTTPS, `www` redirect) lives in `mygateappbackend/deploy/nginx/safegate-web.conf`.
- Repository settings: secrets `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `HOSTINGER_HOST`, `HOSTINGER_USER`,
  `HOSTINGER_SSH_KEY`, `HOSTINGER_KNOWN_HOSTS` (optional `HOSTINGER_PORT`); variable `DEPLOY_ENABLED=true`.
  `API_BASE_URL` defaults to the temporary `https://safegate-api.mytripsafar.com/api/v1`; set the variable to switch.
- Nothing is copied to the VPS by hand: the pipeline creates `/opt/safegate-admin` and its `.env` (with `API_ORIGIN`
  derived from `API_BASE_URL`) on the first deploy.

Full server setup, first deploy and rollback: [mygateappbackend/deploy/README.md](https://github.com/vetotech12345/mygateappbackend/blob/main/deploy/README.md).

## Known gaps

- Backend features that do not exist yet: see [docs/MISSING_BACKEND_APIS.md](docs/MISSING_BACKEND_APIS.md) (platform-wide
  operational metrics, more visitor/delivery filters, occupancy filter, scheduled notices, admin editing of family
  members, a cookie-based session, …) and, for parking,
  [docs/MISSING_PARKING_BACKEND_APIS.md](docs/MISSING_PARKING_BACKEND_APIS.md) (slot / session status filters, a daily
  entry series and occupancy trend, gate and vehicle-type filters, receipt PDF, rate history, …).
- Parking integration is mock-tested only (see above).
- `npm run lint` cannot run on this machine: Windows Application Control blocks Oxlint's native binary. Run it in CI
  or after allowing the binary.
- The project folder is `mygateweb` (the workspace this was built in); the package is named `mygateapp-admin`.
- The brief suggested shadcn/ui; the components here are written in the same style on Radix primitives without the
  shadcn CLI.
