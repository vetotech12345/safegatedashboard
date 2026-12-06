# Missing backend APIs

Features in the Phase 1 dashboard brief that the Spring Boot backend does not support yet. For each one the
dashboard **does not invent data**: it hides the control or shows "Not available from the backend yet".

None of these were added to the backend (changes need your approval). Each item has a proposed contract.
Vehicles & parking gaps are listed separately in [MISSING_PARKING_BACKEND_APIS.md](MISSING_PARKING_BACKEND_APIS.md).

## High priority

### 1. Platform-wide operational metrics (super admin dashboard)

Brief asks for today's visitors, open complaints, visitor trends and pending approvals across all societies.
`/platform/stats` only returns society and member counts.

Proposed: `GET /api/v1/platform/dashboard?from&to`

```json
{ "visitorsToday": 182, "openComplaints": 14, "pendingResidentRequests": 6,
  "dailyVisitors": [{ "date": "2026-11-10", "total": 160 }],
  "societiesBySubscription": { "TRIAL": 2, "BASIC": 5, "PREMIUM": 1 } }
```

Role: `SUPER_ADMIN` (`PLATFORM_STATS_VIEW`).

### 2. HttpOnly cookie session for the browser

The backend issues bearer tokens only, and CORS has `allowCredentials=false`. The dashboard therefore keeps the
access token in memory and the rotating refresh token in `sessionStorage` (tab-scoped). An XSS bug could still
read `sessionStorage`.

Proposed: `POST /auth/verify-otp` and `/auth/refresh` set the refresh token as
`Set-Cookie: mg_refresh=…; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` when the request carries
`X-Client: web`, and `/auth/refresh` / `/auth/logout` read it from the cookie. CORS for the admin origin would
need `allowCredentials=true`.

### 3. More visitor and delivery filters

`GET /visitors` supports `scope, status, q, from, flatId`. The brief also asks for:

| Param | Meaning |
| --- | --- |
| `to` (instant) | End of a date range |
| `gateId` | Gate filter |
| `type` | Visitor type |
| `approvalStatus`, `movementStatus` | Filter on the precise fields |

Same for `GET /deliveries`: `to`, `gateId`, `category`, `status`.

### 4. Flat occupancy in lists

`GET /flats` returns `occupants: null` (only `GET /flats/{id}` fills it) and cannot filter occupied / vacant flats.
The dashboard currently loads all active residents (paged) to show occupancy per row and per tower. Proposed:
`occupied=true|false` filter and an `occupantCount` (or the occupants) in list responses.

## Medium priority

### 5. Admin management of family members

Only residents can add/remove family members (`/residents/me/family-members`). Proposed:
`POST /api/v1/residents/{id}/family-members`, `DELETE /api/v1/residents/{id}/family-members/{memberId}`
(`RESIDENT_MANAGE`).

### 6. Edit and delete wings

Wings can only be created. Proposed: `PUT /towers/{towerId}/wings/{id}` `{ name }`, `DELETE …` (409 if flats exist).

### 7. Scheduled notices

`publishedAt` is set at publish time. Proposed: `publishAt` (instant) on `NoticeRequest`, plus a `SCHEDULED`
status and a job that publishes when due.

### 8. Platform admin directory

Society admins can only be listed per society. Proposed: `GET /api/v1/platform/admins?q&societyId&status&page&size`
→ `Page<{ userId, name, mobile, email, status, societies: [{ id, name }] }>`.

Also missing: editing another admin's name or email (`PUT /api/v1/users/{id}` for `PLATFORM_ADMIN_MANAGE`).

### 9. Role-permission matrix

No endpoint returns which permissions each role has. The dashboard shows a static copy of migration V8, labelled as
such. Proposed: `GET /api/v1/roles` → `[{ code, description, scope, permissions: [] }]` (read-only).

### 10. Resident activity summary

No per-resident activity endpoint. The details page shows the flat's recent visitors instead
(`GET /visitors?flatId=`). Proposed: `GET /api/v1/residents/{id}/activity?kind&page&size`.

## Low priority

### 11. Sign out of all sessions

`POST /auth/logout` revokes one refresh session. Proposed: `POST /auth/logout-all` (revokes all sessions of the caller).

### 12. Real-time events for the web

No WebSocket / SSE. The dashboard polls (visitors every 15 s, dashboard every 30 s). Proposed:
`GET /api/v1/events` (SSE) streaming `{ type, referenceId }` for the admin's society.

### 13. Server-side CSV export

CSV export is generated in the browser from pages already loaded (max 100 rows per page; reports export their full
aggregated data). Proposed for large exports: `GET /api/v1/reports/{kind}.csv?from&to`.

## Mock-first features (dashboard built against a proposed contract)

### 14. Emergency alerts (SOS): admin access

The dashboard's SOS monitor (`/society/sos`) runs on the mock only. It uses the paths of the Flutter app's
**proposed** contract (`mygateappflutter` `docs/API_INTEGRATION.md` § Emergency alerts), which the backend does not
implement yet, and needs these **additions** to it (that contract gives the actions to guards only):

| Method | Path | Admin rule needed |
| --- | --- | --- |
| GET | `/api/v1/emergency-alerts?active=true\|false&page=&size=` | `SOCIETY_ADMIN` of the `X-Society-Id` society sees every alert of that society, newest first. `active=true` = `RAISED`, `ACKNOWLEDGED`, `RESPONDING` |
| GET | `/api/v1/emergency-alerts/{id}` | Same scope; 404 `EMERGENCY_ALERT_NOT_FOUND` for another society's alert |
| POST | `/api/v1/emergency-alerts/{id}/acknowledge` | Allowed for admins too. Only from `RAISED`, else 409 `ALERT_ALREADY_ACKNOWLEDGED`; closed alert 409 `ALERT_CLOSED`. Sets `acknowledgedBy {name, mobile}` and `acknowledgedAt` |
| POST | `/api/v1/emergency-alerts/{id}/resolve` | Allowed for admins too. Body `{ "note": string }`, **required for admins** (1–200 chars, 400 `VALIDATION_FAILED` on `note`); closed alert 409 `ALERT_CLOSED`. Sets `status RESOLVED`, `closedAt`, `closingNote` |

Response body (all four): the contract's `EmergencyAlert`

```json
{ "id": "uuid", "category": "MEDICAL|FIRE|SECURITY|LIFT_STUCK|ANIMAL|OTHER",
  "status": "RAISED|ACKNOWLEDGED|RESPONDING|RESOLVED|CANCELLED",
  "flat": { "id": "uuid", "tower": "A", "wing": null, "number": "1203", "label": "A-1203" },
  "raisedBy": { "name": "…", "mobile": "98…" }, "raisedAt": "instant", "note": "…|null",
  "acknowledgedBy": { "name": "…", "mobile": "…" } , "acknowledgedAt": "instant|null",
  "closedAt": "instant|null", "closingNote": "…|null", "notifiedFamily": ["…"], "history": [TimelineEvent] }
```

Also needed: permission codes (the dashboard uses the placeholders `EMERGENCY_ALERT_VIEW` / `EMERGENCY_ALERT_MANAGE`
from `src/utils/permissions.ts` § PROPOSED), a `EMERGENCY_ALERT` notification `referenceType`, and an `EMERGENCY_ALERT`
notification to the society's admins when an alert is raised. Without push for the web, the monitor polls every 10 s.

### 15. Polls and events: admin moderation

The dashboard's moderation page (`/society/community`) runs on the mock only. It uses the Flutter app's **proposed**
contract (`docs/API_INTEGRATION.md` § Polls, § Events), which says "Residents only", lets only the poll's creator close
it and only the organizer cancel an event (with no body). The dashboard needs these **additions**:

| Method | Path | Admin rule needed |
| --- | --- | --- |
| GET | `/api/v1/polls?scope=OPEN\|CLOSED&page=&size=` | `SOCIETY_ADMIN` of the `X-Society-Id` society sees every poll. Same sort as the contract. `myOptionId` is `null` for admins |
| GET | `/api/v1/polls/{id}` | Same scope; 404 `POLL_NOT_FOUND` for another society's poll |
| POST | `/api/v1/polls/{id}/close` | Allowed for admins (not only the creator). 409 `POLL_CLOSED` when already closed. Sets `closedEarlyAt` and the new `closedEarlyBy`; results are kept |
| GET | `/api/v1/events?scope=UPCOMING\|PAST&page=&size=` | Admins see every event of the society. `myPeople` is `null` for admins |
| GET | `/api/v1/events/{id}` | Same scope; 404 `EVENT_NOT_FOUND` |
| POST | `/api/v1/events/{id}/cancel` | Allowed for admins. **New body** `{ "reason": string }`, required for admins (1–200 chars; 400 `VALIDATION_FAILED` on `reason`). 409 `EVENT_CANCELLED` / `EVENT_OVER`. Notifies the organizer and everyone who RSVP'd with the reason |

New response fields (on top of the contract's):

- `Poll.closedEarlyBy: { id, name } | null`
- `SocietyEvent.rsvpCount: number` (households that RSVP'd; `goingCount` counts people), `cancelledAt`, `cancelledBy: { id, name } | null`, `cancellationReason`

There is no combined endpoint: the "All" tab loads up to 5 pages of 100 from each of the four scopes and pages them in
the browser. A `GET /api/v1/community?state=&page=&size=` (polls and events in one page) would remove that.
Placeholder permission codes: `COMMUNITY_VIEW`, `COMMUNITY_MODERATE` (`src/utils/permissions.ts` § PROPOSED).

### 16. Gate passes and kid exit passes: admin log

The dashboard's read-only log (`/society/passes`) runs on the mock only, against the Flutter app's **proposed**
contract (`docs/API_INTEGRATION.md` § Gate passes, § Kid exit passes). That contract gives read access to residents
(their flats) and guards (the society) only, and its lists filter by `scope` alone.

Needed for admins (read-only; no admin action on a pass is wanted):

| Method | Path | Admin rule needed |
| --- | --- | --- |
| GET | `/api/v1/gate-passes?scope=CURRENT\|PAST&page=&size=` | `SOCIETY_ADMIN` of the `X-Society-Id` society sees every pass of that society |
| GET | `/api/v1/gate-passes/{id}` | Same scope; 404 `GATE_PASS_NOT_FOUND` for another society's pass |
| GET | `/api/v1/kid-exit-passes?scope=CURRENT\|PAST&page=&size=` | Same, all flats of the society |
| GET | `/api/v1/kid-exit-passes/{id}` | Same scope; 404 `KID_PASS_NOT_FOUND` |

Responses: the contract's `GatePass` / `KidExitPass` unchanged.

**Filters the contract does not have.** The dashboard loads every page of both scopes (up to 1,000 passes each) and
filters in the browser, with a note on screen. For larger societies, please add to both list endpoints:

| Param | Meaning |
| --- | --- |
| `from`, `to` (`LocalDate`, inclusive) | Validity window overlaps the range |
| `flatId` | One flat |
| `status` | Any status value of that pass type (also beyond the CURRENT / PAST split) |
| `purpose` (gate passes) / `accompanied=true\|false` (kid passes) | Pass type |
| `q` | Code, carrier, vehicle, item, child or companion |

and a server-side export, e.g. `GET /api/v1/gate-passes.csv?<same filters>` (see #13). Placeholder permission code:
`GATE_PASS_LOG_VIEW` (`src/utils/permissions.ts` § PROPOSED).

### 17. Amenity booking (new feature)

No part of this exists in the backend or the Flutter app. The dashboard team wrote a full proposed contract in
[contracts/amenities.md](contracts/amenities.md): amenities with time-slot configuration and blackout dates, a booking
queue with approve / reject, the double-booking guard (`SLOT_FULL`, checked in the same transaction as the update), and
"deactivate, never hard-delete" for amenities with booking history. The dashboard runs it on the mock only. Please
review it with the Flutter team before building it.

### 18. Maintenance billing (new feature)

No part of this exists in the backend or the Flutter app. The dashboard team wrote a proposed contract in
[contracts/billing.md](contracts/billing.md): rate configuration (per flat / per sq ft), a month preview, **idempotent**
month runs (unique flat + period, plus `Idempotency-Key`), bills with partial payments capped at the balance, and a
defaulters report with ageing buckets. Money stays the `Money` decimal-string DTO on the wire; the dashboard does all of
its own arithmetic in integer paise (`src/utils/money.ts`). The dashboard runs it on the mock only. Please review it with
the Flutter team before building it.

## Not a gap (by design)

- **Admin approval of visitors or deliveries**: the backend only lets residents decide and guards record movements.
  The dashboard is read-only for these records, as the brief requires.
- **Role editing**: roles come from the backend; there is no endpoint and none should be added for the dashboard.
