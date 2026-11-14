# Flutter feature analysis

Inspected on 2026-11-11: `C:\Users\hp\Desktop\mygateapp` (git `02fd4da`). Nothing in the Flutter app was modified.

## What the app is

"SafeGate" (`pubspec.yaml` name `society_app`) — one Flutter app for **residents** and **security guards**.
After OTP login, the backend role picks the dashboard. Flutter 3.44 / Dart 3.12, Riverpod 3, GoRouter 17,
Dio 5, flutter_secure_storage, Firebase Messaging.

Admins do **not** use the mobile app. `AppUserDto` blocks any role other than `RESIDENT` / `GUARD`.

## Network layer

| Item | Flutter behaviour (file) | Admin dashboard consequence |
| --- | --- | --- |
| Endpoints | `lib/core/network/api_endpoints.dart` — all under `/api/v1` | Same base path |
| Auth | Bearer access token; `AuthInterceptor` refreshes **once** on 401, shared across concurrent requests; signs out if refresh returns 4xx, not on network errors | React client copies the same rule (`src/services/apiClient.ts`) |
| Token storage | `flutter_secure_storage` | Browser has no secure storage; see `ADMIN_API_MAPPING.md` § Session |
| Errors | `dio_error_mapper.dart` maps 400/422 → field errors, 401 → session expired, 403 → access denied, 404, 409 → refresh, 5xx → retry | Same mapping in `src/services/apiError.ts` |
| Pagination | `Paginated.fromSpringPage` reads `content, number, totalPages, last, totalElements` | Same `Page<T>` type |
| Society scope | Never sends a society; backend derives it | Admin sends `X-Society-Id` |
| Real-time | Push (FCM) + polling every 5 s on pending approval screens | Admin uses polling (no WebSocket/SSE in backend) |

## Workflows the admin dashboard observes

### Visitor (walk-in)

1. Guard creates the request — `POST /visitors` → `status PENDING`, `approvalStatus PENDING`, `movementStatus NOT_ENTERED`.
2. Resident approves/rejects in the app — `POST /visitors/{id}/approve|reject`.
3. Guard records entry — `POST /visitors/{id}/entry` → `CHECKED_IN` / `INSIDE`.
4. Guard records exit — `POST /visitors/{id}/exit` → `CHECKED_OUT` / `EXITED`.

Rules (backend + Flutter mock): decided once (409 afterwards); rejected visitors can never enter (403);
duplicate entry/exit → 409. **The admin dashboard only reads these records.**

### Visitor (pre-approved invite)

Resident creates `POST /visitors/invites` → `PRE_APPROVED` with a 6-digit `passCode` and a validity window.
Guard verifies with `POST /visitors/verify-pass`, then records entry. Expired invites become `EXPIRED`.
Admin view: `GET /visitor-invitations`.

### Delivery

Guard registers (`POST /deliveries`); the society's category rule decides `PENDING` (needs approval) or
`APPROVED`. Resident approves / rejects / asks to leave at gate. Guard records entry → `ENTERED`, exit →
`COMPLETED`. Admin view: `GET /deliveries?scope=`. Approval rules per category are edited by the admin
in **society settings** (`deliveryApprovalRules`).

### Domestic staff

Guard (on duty, with `STAFF_ATTENDANCE`) checks staff in/out; residents of assigned flats are notified.
Staff registration and flat assignment are **admin-only** — the Flutter app has no screen for it.

### Complaints

Resident raises (`POST /complaints`, optional photo). Flutter says "status changes come from the admin
panel" — the admin dashboard owns `PATCH /complaints/{id}/status`, remarks, comments and assignment.
Residents receive `COMPLAINT_UPDATE` notifications.

### Notices

Flutter only reads published notices (`GET /notices`) and marks them read. Creation, drafts, publishing
and attachments are **admin-only**.

## Enum values shared with Flutter

| Enum | Values |
| --- | --- |
| Visitor display status | `PENDING, APPROVED, REJECTED, PRE_APPROVED, CHECKED_IN, CHECKED_OUT, CANCELLED, EXPIRED` |
| Visitor type | Flutter: `GUEST, FAMILY, SERVICE, CAB, OTHER`; backend adds `DELIVERY` |
| Delivery status | `PENDING, APPROVED, REJECTED, LEFT_AT_GATE, ENTERED, COMPLETED, CANCELLED` |
| Delivery category | `FOOD, GROCERY, COURIER, ECOMMERCE, OTHER` |
| Staff category | `MAID, DRIVER, COOK, CLEANER, OTHER` |
| Complaint status | `OPEN, IN_PROGRESS, RESOLVED, CLOSED` |
| Complaint category | `PLUMBING, ELECTRICAL, LIFT, SECURITY, HOUSEKEEPING, PARKING, AMENITIES, OTHER` |
| Notice category | `GENERAL, MAINTENANCE, EVENT, FINANCE, SAFETY` |
| Guard permission | `VISITOR_ENTRY, DELIVERY_ENTRY, STAFF_ATTENDANCE` |
| Occupancy | `OWNER, TENANT` |
| Notification type | `VISITOR_APPROVAL_REQUEST, VISITOR_APPROVED, VISITOR_REJECTED, VISITOR_CHECKED_IN, DELIVERY_ARRIVAL, DOMESTIC_HELP_ARRIVAL, COMPLAINT_UPDATE, ANNOUNCEMENT, GENERAL` |

## Things the admin must set up for the mobile app to work

From the backend mapping document (§ 8, item 9): Flutter's `AppUserDto` requires `guard.gate`.
**A guard without a gate assignment cannot sign in to the mobile app.** The dashboard therefore warns
when a guard has no active assignment and offers the gate assignment in the create form.

## Mock data alignment

The Flutter mock (`lib/mock/mock_seed.dart`) and the backend dev seed (`dev/DevDataSeeder.java`) use the
same society (Greenwood Residency, Pune; towers A–C, 14 floors × 4 flats; Main and Service gates) and the
same mobile numbers. The dashboard's development mock (`src/mocks/`) uses that data too, plus four more
fictional societies (one inactive, one still onboarding) so the super-admin pages have something to show.
