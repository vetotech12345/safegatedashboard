# Backend API analysis

Inspected on 2026-11-11 by reading the Java source. Nothing in the backend was modified.

## Where the backend is

| Path given in the brief | Result |
| --- | --- |
| `C:\Users\hp\Desktop\mygateapp-backend` | **Does not exist** |
| `C:\Users\hp\Downloads\mygateapp-backend.zip` | Empty Spring Initializr skeleton (one `Application.java`, no controllers). Not used. |
| `C:\mygateappbackend\mygateapp-backend` | **The real backend.** Git commit `60d535e`. All analysis below comes from here. |

## Stack

| Item | Value (from `pom.xml`, `README.md`) |
| --- | --- |
| Runtime | Java 21, Spring Boot 4.1.2, Spring Security 7 (OAuth2 resource server, HS256 JWT) |
| Persistence | Spring Data JPA / Hibernate 7, PostgreSQL 17, Flyway (8 migrations, 43 tables) |
| Cache / limits | Redis 7 (OTP codes, rate limits, idempotency keys) |
| Docs | springdoc-openapi 3 — Swagger UI at `/swagger-ui/index.html`, JSON at `/v3/api-docs` |
| Push | Firebase Admin SDK (outbox + retries) |
| Tests | 117 tests (JUnit 5, Testcontainers) reported passing in the backend README |

## Conventions the React app must follow

Source: `docs/api-contracts.md`, `common/dto/*`, `exception/*`, `security/SecurityConfig.java`.

| Topic | Contract |
| --- | --- |
| Base URL | `http://localhost:8080/api/v1` (dev) |
| Success body | The resource itself. **No envelope.** |
| Pagination | Query `page` (0-based), `size` (default 20, max 100), `sort=field,asc\|desc` on admin lists. Response `PageResponse<T>`: `content, number, size, totalElements, totalPages, first, last, numberOfElements, empty` |
| Sort whitelist | societies: `name, code, city, createdAt, status` · flats: `flatNumber, floorNumber, createdAt` · residents: `createdAt, status, startDate` · guards: `createdAt, employeeCode, status` · complaints: `updatedAt, createdAt, status` |
| Errors | `{ success:false, code, message, errors:[{field,message}], timestamp, path }`. `message` is safe to show. Codes in `exception/ErrorCode.java` |
| Dates | Instants are ISO-8601 UTC. Report ranges and `workingSince`/`startDate` are `LocalDate` (`2026-11-04`). Shift times are `LocalTime` (`08:00`) |
| Ids | UUID strings |
| Enums | `UPPER_SNAKE_CASE` |
| Society context | `X-Society-Id: <uuid>` header. Admin endpoints also accept `societyId` query/body. Without it the backend uses the caller's first active membership; a **super admin with no membership gets `400 SOCIETY_CONTEXT_REQUIRED`** |
| Idempotency | Optional `Idempotency-Key` (8–100 chars) on POST |
| Rate limits | 240 req/min per user; OTP 30 s cooldown, 5/h per number → `429` + `Retry-After` |
| Files | Responses contain signed URLs `/api/v1/files/{id}?expires=…&signature=…` valid 1 hour, usable without a bearer token |
| CORS | Allowed headers: `Authorization, Content-Type, Accept, X-Society-Id, Idempotency-Key`. `allowCredentials=false`. Dev profile allows `http://localhost:5173` |

### Status code semantics

| Code | Meaning for the dashboard |
| --- | --- |
| 400 | `VALIDATION_FAILED` with field errors; business rule errors (`SOCIETY_CONTEXT_REQUIRED`, `OTP_INVALID`) |
| 401 | `UNAUTHORIZED`, `INVALID_TOKEN`, `SESSION_REVOKED`, `INVALID_REFRESH_TOKEN`, `REFRESH_TOKEN_REUSED` |
| 403 | `ACCESS_DENIED`, `SOCIETY_ACCESS_DENIED`, `USER_INACTIVE`, `NO_ACTIVE_MEMBERSHIP` |
| 404 | Not found — **also returned for records of another society** (ids cannot be probed) |
| 409 | State conflicts (`RESIDENT_NOT_PENDING`, `FLAT_NUMBER_TAKEN`, `INVALID_STATUS_TRANSITION`, `CONCURRENT_UPDATE` …) |
| 413 / 415 | File too large / unsupported type |
| 429 | Rate limited |

## Authentication

Source: `auth/controller/AuthController.java`, `auth/dto/AuthDtos.java`, `docs/api-contracts.md` § Token handling.

- **Mobile number + OTP only.** There is no username/password login.
- `POST /auth/request-otp` `{ mobile, countryCode }` → `{ requestId, resendAfterSeconds, expiresInSeconds }`
- `POST /auth/verify-otp` `{ mobile, otp, requestId, countryCode }` → `TokenResponse { accessToken, refreshToken, tokenType, expiresIn (900), refreshExpiresIn (2592000), user: UserMeResponse }`
- `POST /auth/refresh` `{ refreshToken }` → same `TokenResponse`. **The refresh token rotates; reusing an old one revokes the whole session (`REFRESH_TOKEN_REUSED`).** Concurrent 401s must share one refresh call.
- `POST /auth/logout` `{ refreshToken }` → 204 (no bearer needed)
- Bearer tokens only. **No cookie session exists**, and CORS does not allow credentials.
- Mobile rule (`common/MobileNumbers.java`): for `+91`, 10 digits starting 6–9.
- OTP format: `^\d{4,8}$` (6 digits in practice).

### `UserMeResponse` (GET `/users/me`, also `/auth/me`)

```
id, name, mobile, countryCode, email, role, roles[], status, profileComplete, avatarUrl,
activeSocietyId, resident{…}|null, guard{…}|null,
memberships[{ societyId, societyName, role, status }]
```

Important: `role` is resolved with precedence `RESIDENT > GUARD > SOCIETY_ADMIN` for the active society
(`users/service/UserMeService.java`). A person who is both resident and admin gets `role: RESIDENT`.
**The dashboard therefore decides access from `roles[]` (contains `SUPER_ADMIN`) and `memberships[]`
(entries with `role: SOCIETY_ADMIN`), not from `role`.**

## Roles and permissions

Source: `security/Role.java`, `security/Permission.java`, migration `V8__seed_roles_and_permissions.sql`, `security/AccessService.java`.

| Role | Scope | Permissions (V8 seed) |
| --- | --- | --- |
| `SUPER_ADMIN` | Platform (`user_roles` table) | All `PLATFORM_*` + every society-admin permission in **any** society |
| `SOCIETY_ADMIN` | Per society (`society_memberships`) | `SOCIETY_VIEW, SOCIETY_UPDATE, STRUCTURE_MANAGE, RESIDENT_VIEW, RESIDENT_MANAGE, GUARD_MANAGE, GATE_MANAGE, VISITOR_LOG_VIEW, DELIVERY_LOG_VIEW, STAFF_VIEW, STAFF_MANAGE, COMPLAINT_MANAGE, NOTICE_MANAGE, NOTICE_READ, REPORT_VIEW, AUDIT_VIEW` |
| `RESIDENT`, `GUARD` | Per society | Mobile app only |

Enforcement: `@PreAuthorize` on controllers plus `AccessService.require(societyId, permission)` in services.
A resource outside the caller's societies is reported as 404. `X-Society-Id` for a society the caller does
not belong to → `403 SOCIETY_ACCESS_DENIED`. There is **no API to read the permission matrix** at runtime.

## Modules and endpoints relevant to the admin dashboard

All paths are under `/api/v1`. "Admin" = `SOCIETY_ADMIN` or `SUPER_ADMIN`.

### Societies & platform (`society/controller/*`)

| Method | Path | Roles | Request → Response |
| --- | --- | --- | --- |
| GET | `/societies?q&status&page&size&sort` | Admin (super: all; society admin: own) | → `Page<SocietyResponse>` |
| POST | `/societies` | SUPER_ADMIN | `CreateSocietyRequest` → `SocietyResponse` (201) |
| GET | `/societies/{id}` | Admin | → `SocietyResponse` |
| PUT | `/societies/{id}` | Admin | `UpdateSocietyRequest` (code is immutable) → `SocietyResponse` |
| PATCH | `/societies/{id}/status` | SUPER_ADMIN | `{ status, subscriptionPlan?, subscriptionValidUntil?, reason? }` |
| GET/PUT | `/societies/{id}/settings` | Admin | `SettingsDto` |
| GET | `/societies/{id}/admins` | Admin | → `MemberResponse[]` |
| POST | `/societies/{id}/admins` | SUPER_ADMIN | `{ name, mobile, countryCode?, email? }` → `MemberResponse` |
| DELETE | `/societies/{id}/admins/{userId}` | SUPER_ADMIN | 204 |
| GET | `/platform/stats` | SUPER_ADMIN | → `{ totalSocieties, activeSocieties, inactiveSocieties, activeResidents, activeGuards, activeSocietyAdmins, totalUsers }` |
| GET/PUT | `/platform/settings` | SUPER_ADMIN | `PlatformSettingDto[]` / `{ key: value }` |
| PATCH | `/users/{id}/status` | SUPER_ADMIN | `{ status: ACTIVE\|INACTIVE, reason? }` |
| GET | `/config/lookups` | Any signed-in user | `LookupsResponse` |

`CreateSocietyRequest`: `code` (`^[A-Za-z0-9-]{3,20}$`), `name` (≤120), `addressLine1` (≤200), `addressLine2?`, `city`, `state` (≤80), `pinCode` (`^[A-Za-z0-9 -]{3,10}$`), `country?` (≤60), `contactPhone?` (≤20), `contactEmail?`, `timeZone?` (≤40), `subscriptionPlan?` (`TRIAL|BASIC|PREMIUM`), `subscriptionValidUntil?` (date).

`SocietyResponse`: `id, code, name, addressLine1, addressLine2, city, state, pinCode, country, contactPhone, contactEmail, timeZone, status (ACTIVE|INACTIVE), subscriptionPlan, subscriptionValidUntil, createdAt, updatedAt`.

`SettingsDto`: `maxInviteValidityHours (1–720), approvalTimeoutSeconds (30–3600), pendingVisitorExpiryMinutes (5–1440), visitorRetentionDays (30–3650), visitPurposes[] (≤30), deliveryCompanies[] (≤50), deliveryApprovalRules { FOOD|GROCERY|COURIER|ECOMMERCE|OTHER: boolean }`.

### Towers, wings, flats (`flats/controller/FlatController.java`)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/towers?societyId` | Plain array of `TowerResponse { id, societyId, code, name, floorCount, status, wings[{id,towerId,name}], createdAt }` |
| POST | `/towers` | `{ societyId?, code (^[A-Za-z0-9-]{1,10}$), name (≤60), floorCount? (0–200) }` |
| PUT | `/towers/{id}` | `{ code, name, floorCount?, status? }` |
| GET/POST | `/towers/{id}/wings` | `{ name (≤40) }` |
| GET | `/flats?societyId&towerId&wingId&status&q&page&size&sort` | `Page<FlatResponse>` |
| POST | `/flats` | `{ towerId, wingId?, floorNumber (-5–200), flatNumber (^[A-Za-z0-9/-]{1,20}$), flatType? (≤20), areaSqft? }` → 409 `FLAT_NUMBER_TAKEN` on duplicates |
| POST | `/flats/bulk` | `{ towerId, wingId?, fromFloor, toFloor, unitsPerFloor (1–50), flatType? }` → `{ created, skipped, skippedNumbers[] }` (existing numbers skipped) |
| GET/PUT | `/flats/{id}` | `FlatResponse { id, societyId, towerId, towerCode, towerName, wingId, wingName, floorNumber, flatNumber, label, flatType, areaSqft, status, occupants[{membershipId,userId,name,occupancy,status,primary}], createdAt }` |
| PATCH | `/flats/{id}/status` | `StatusRequest { status: ACTIVE\|INACTIVE, reason? }` |
| GET | `/flats/{id}/occupancy-history` | `OccupancyRecord[]` |

Floors are not a separate entity: a flat has `floorNumber`, a tower has `floorCount`.

`occupants` is only filled by `GET /flats/{id}`; list, update and status responses send `occupants: null`
(`FlatService.java`, confirmed against the running server).

### Residents (`residents/controller/ResidentController.java`)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/residents?societyId&status&towerId&flatId&q&page&size&sort` | `status`: `PENDING\|ACTIVE\|REJECTED\|ENDED` |
| POST | `/residents` | `{ name, mobile, countryCode?, email?, flatId, occupancy (OWNER\|TENANT), primary?, startDate? }`. Admin-created residents are `ACTIVE` |
| GET/PUT | `/residents/{id}` | PUT `{ name?, email?, occupancy?, primary? }` |
| POST | `/residents/{id}/approve` | Only `PENDING` (else 409 `RESIDENT_NOT_PENDING`) |
| POST | `/residents/{id}/reject` | `{ reason? }` |
| POST | `/residents/{id}/end` | `{ endDate?, reason? }` move-out |
| POST | `/residents/{id}/transfer` | `{ flatId, occupancy?, startDate?, reason? }` |

`ResidentResponse` (one membership of one flat): `id, userId, name, mobile, email, flat (FlatRef), occupancy, status, primary, startDate, endDate, endReason, approvedAt, createdAt, familyMembers[{id,flatId,name,relation,mobile}]`.

### Guards & gates (`guards/controller/GuardController.java`)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/guards?societyId&status&q&page&size&sort` | `Page<GuardResponse>` |
| POST | `/guards` | `{ societyId?, name, mobile, countryCode?, employeeCode?, agencyName?, permissions?[], gateId?, shiftName?, shiftStart?, shiftEnd? }` |
| GET/PUT | `/guards/{id}` | PUT `{ name?, employeeCode?, agencyName?, permissions? }` |
| PATCH | `/guards/{id}/status` | `StatusRequest` |
| POST | `/guards/{id}/assignments` | `{ gateId, shiftName?, shiftStart?, shiftEnd? }` (replaces current) |
| GET | `/guards/{id}/assignments` | `AssignmentView[]` history |
| GET | `/guards/{id}/activity?page&size` | `Page<{ at, kind, title, referenceId, status }>` |
| GET/POST | `/gates?societyId` | `GateResponse { id, societyId, name, gateType (MAIN\|SERVICE\|PEDESTRIAN\|VEHICLE\|OTHER), status, createdAt }` |
| PUT | `/gates/{id}` | `{ name, gateType? }` |
| PATCH | `/gates/{id}/status` | `StatusRequest` |

`GuardResponse`: `id, societyId, userId, name, mobile, employeeCode, agencyName, status, onDuty, dutyChangedAt, permissions[] (VISITOR_ENTRY|DELIVERY_ENTRY|STAFF_ATTENDANCE), assignment { id, gate, shiftName, shiftStart, shiftEnd, shiftLabel, active, validFrom, validUntil } | null, createdAt`.

### Visitors (`visitors/controller/VisitorController.java`) — read-only for admins

| Method | Path | Admin may call? |
| --- | --- | --- |
| GET | `/visitors?scope&status&q&from&flatId&page&size` | Yes (whole society) |
| GET | `/visitors/{id}` | Yes |
| GET | `/visitor-invitations?scope&page&size` | Yes |
| POST | `/visitors`, `/visitors/{id}/entry`, `/exit`, `/verify-pass` | **No — GUARD only** |
| POST | `/visitors/{id}/approve`, `/reject`, `/visitors/invites` | **No — RESIDENT only** |

`scope`: `PENDING | EXPECTED | INSIDE | HISTORY`. `status` (display): `PENDING, APPROVED, REJECTED, PRE_APPROVED, CHECKED_IN, CHECKED_OUT, CANCELLED, EXPIRED`.

`VisitorResponse`: `id, name, mobile, type (GUEST|FAMILY|SERVICE|DELIVERY|CAB|OTHER), photoUrl, flat, gate, purpose, status, approvalStatus (PENDING|APPROVED|REJECTED|CANCELLED|EXPIRED), movementStatus (NOT_ENTERED|INSIDE|EXITED), source (WALK_IN|INVITATION), requestedAt, decidedAt, decidedBy, rejectionReason, entryAt, exitAt, vehicleNumber, createdBy, passCode, validFrom, validUntil, guestCount, notes, history[TimelineEvent]`.

**Approval and movement are separate fields.** There is no admin approval override endpoint.

### Deliveries (`deliveries/controller/DeliveryController.java`) — read-only for admins

`GET /deliveries?scope&q&from&flatId&page&size` (scope `PENDING|ACTIVE|HISTORY`), `GET /deliveries/{id}`.
Writes are GUARD (create, entry, exit) or RESIDENT (approve, reject, leave-at-gate) only.

`DeliveryResponse`: `id, category (FOOD|GROCERY|COURIER|ECOMMERCE|OTHER), company, agentName, agentMobile, flat, gate, status (PENDING|APPROVED|REJECTED|LEFT_AT_GATE|ENTERED|COMPLETED|CANCELLED), approvalStatus (PENDING|APPROVED|REJECTED|LEFT_AT_GATE|CANCELLED), movementStatus, requestedAt, requiresApproval, decidedAt, decidedBy, entryAt, exitAt, packageCount, notes, history[]`.

### Domestic staff (`domesticstaff/controller/DomesticStaffController.java`)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/domestic-staff?q&presence&category&page&size` | presence `INSIDE\|OUTSIDE`; category `MAID\|DRIVER\|COOK\|CLEANER\|OTHER` |
| POST | `/domestic-staff` | `StaffRequest { societyId?, name, mobile, category, flatIds?[] (≤50), passNumber?, workingSince? (date) }` |
| GET/PUT | `/domestic-staff/{id}` | PUT replaces flat assignments when `flatIds` is sent |
| PATCH | `/domestic-staff/{id}/status` | `StatusRequest` |
| POST | `/domestic-staff/{id}/photo` | multipart part `photo` (JPEG/PNG/WebP, ≤5 MB) |
| GET | `/domestic-staff/{id}/attendance?from&page&size` | `Page<AttendanceResponse>` |
| GET | `/domestic-staff/attendance?staffId&from&page&size` | Same, society-wide |

Check-in/out is GUARD only.

### Complaints (`complaints/controller/ComplaintController.java`)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/complaints?status&category&flatId&q&page&size&sort` | Admin: whole society |
| GET | `/complaints/{id}` | Includes `history[]` and `comments[]` (internal comments visible to admins) |
| PUT | `/complaints/{id}` | Admin: `{ assignedToUserId?, adminRemarks? (≤500) }` |
| PATCH | `/complaints/{id}/status` | `{ status, remarks? (≤500) }` |
| POST | `/complaints/{id}/comments` | `{ body (≤1000), internal? }` → `CommentResponse` |

Transitions (`Complaint.TRANSITIONS`): `OPEN → IN_PROGRESS|RESOLVED|CLOSED`, `IN_PROGRESS → RESOLVED|CLOSED`, `RESOLVED → IN_PROGRESS|CLOSED`, `CLOSED → (none)`. Others → 409 `INVALID_STATUS_TRANSITION`.

### Notices (`notices/controller/NoticeController.java`)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/notices?category&unread&includeDrafts&page&size` | Admins add `includeDrafts=true` |
| POST | `/notices` | `{ societyId?, title (≤150), body (≤5000), category, important?, audience? (ALL\|RESIDENTS\|GUARDS\|TOWERS), towerIds?, postedBy? (≤80), publish? }` |
| GET/PUT/DELETE | `/notices/{id}` | |
| POST | `/notices/{id}/publish` | Publishes a draft and notifies its audience |
| POST | `/notices/{id}/attachments` | multipart `file` + optional `name` |

`NoticeResponse`: `id, title, body, category (GENERAL|MAINTENANCE|EVENT|FINANCE|SAFETY), publishedAt, postedBy, important, read, audience (label), audienceType, towerIds[], status (DRAFT|PUBLISHED), attachments[{id,name,url,size}], createdAt, updatedAt`.

### Dashboards, reports, audit, notifications

| Method | Path | Roles | Response |
| --- | --- | --- | --- |
| GET | `/admin/dashboard?societyId` | Admin | `AdminDashboard { societyId, date, visitorsToday, pendingVisitorApprovals, visitorsInside, deliveriesToday, pendingDeliveryApprovals, openComplaints, inProgressComplaints, pendingResidentRequests, activeResidents, activeGuards, guardsOnDuty, staffInside, totalFlats, occupiedFlats, generatedAt }` |
| GET | `/reports/visitors?societyId&from&to` | Admin | `{ from, to, total, entered, rejected, invited, byStatus{}, byType{}, daily[{date,total,breakdown{}}] }` (default last 7 days) |
| GET | `/reports/deliveries?societyId&from&to` | Admin | `{ …, total, entered, rejected, leftAtGate, byCategory{}, byStatus{}, daily[] }` |
| GET | `/reports/complaints?societyId&from&to` | Admin | `{ …, raised, resolved, averageResolutionHours, currentlyOpen, byStatus{}, byCategory{}, daily[] }` |
| GET | `/audit-logs?societyId&action&entityType&entityId&actorId&from&to&page&size` | Admin (super admin may omit `societyId` → all) | `Page<AuditLogResponse>` |
| GET | `/notifications?page&size`, `/notifications/unread-count` | Any user | `{ id, type, title, body, createdAt, read, referenceId, referenceType }` / `{ count }` |
| POST | `/notifications/{id}/read`, `/notifications/read-all` | Any user | |
| GET/PUT | `/users/me/notification-preferences` | Any user | `{ TYPE: boolean }` |
| PATCH | `/users/me` | Any user | `{ name (2–60, letters), email? }` |

## Real-time updates

There is **no WebSocket or SSE endpoint** in the backend. The dashboard uses polling (TanStack Query `refetchInterval`).

## Dev demo accounts (backend `dev` profile)

OTP is `123456`. `9876500100` = society admin of Greenwood Residency. `9876500000` = platform super admin.
