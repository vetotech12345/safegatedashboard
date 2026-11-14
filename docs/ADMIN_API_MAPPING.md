# Admin feature → API mapping

Every admin feature, the backend endpoint it uses, and its status. Vehicles & parking (backend V9) are mapped in
[SOCIETY_PARKING_ADMIN_API_MAPPING.md](SOCIETY_PARKING_ADMIN_API_MAPPING.md).

**Backend status** comes from reading the Java code (`C:\mygateappbackend\mygateapp-backend`).
**Frontend status** values:

| Value | Meaning |
| --- | --- |
| Wired | The React code calls this real endpoint with the backend's DTO shape. In mock mode the same call is answered by the in-browser mock (`src/mocks/`). |
| Live-verified | Also exercised against a running backend (see "Live verification" at the end). |
| Derived | Computed in the browser from data the backend already returned to this admin. |
| Not available | No backend API; the UI says so instead of showing invented data. See `MISSING_BACKEND_APIS.md`. |

Roles: **SA** = `SUPER_ADMIN`, **AD** = `SOCIETY_ADMIN` (in the selected society). Permissions are from migration V8.

## Session

| Topic | Decision |
| --- | --- |
| Credentials | Backend issues bearer tokens only (no cookie session, CORS `allowCredentials=false`). |
| Access token | Kept **in memory only** (`src/services/tokenStore.ts`). Lost on reload, then refreshed. |
| Refresh token | Kept in **`sessionStorage`** so a page reload restores the session in the same tab; it is cleared when the tab closes, on logout, and when refresh fails. Never `localStorage`. An HttpOnly-cookie session would be safer and is listed in `MISSING_BACKEND_APIS.md`. |
| Refresh | One shared `POST /auth/refresh` for concurrent 401s; both tokens replaced (rotation). Any 4xx → session-expired dialog. Network errors keep the session. |
| Society context | `X-Society-Id` header on every request once a society is selected. The selection is a UI preference only; the backend checks membership on every call (`AccessService.currentSocietyId`). |
| Access decision | From `/users/me`: `roles[]` contains `SUPER_ADMIN`, or `memberships[]` has `role: SOCIETY_ADMIN, status: ACTIVE`. Anyone else is signed out with "use the mobile app". |

## 1. Authentication

| Feature | Method & path | Request → Response | Role | Backend | Frontend |
| --- | --- | --- | --- | --- | --- |
| Request OTP | POST `/auth/request-otp` | `{mobile,countryCode}` → `{requestId,resendAfterSeconds,expiresInSeconds}` | public | Implemented | Wired |
| Verify OTP | POST `/auth/verify-otp` | `{mobile,otp,requestId,countryCode}` → `TokenResponse` | public | Implemented | Wired |
| Refresh | POST `/auth/refresh` | `{refreshToken}` → `TokenResponse` | public | Implemented | Wired |
| Logout | POST `/auth/logout` | `{refreshToken}` → 204 | public | Implemented | Wired |
| Restore session / profile | GET `/users/me` | → `UserMeResponse` | any | Implemented | Wired |
| Edit own profile | PATCH `/users/me` | `{name,email}` → `UserMeResponse` | any | Implemented | Wired |

## 2. Super admin dashboard (`/admin/dashboard`)

| Widget | Source | Role | Backend | Frontend |
| --- | --- | --- | --- | --- |
| Total / active / inactive societies, residents, guards, society admins, users | GET `/platform/stats` | SA (`PLATFORM_STATS_VIEW`) | Implemented | Wired |
| Society status distribution | GET `/platform/stats` | SA | Implemented | Wired |
| Society registration trend (by month) | GET `/societies?sort=createdAt,desc&size=100` | SA | Implemented | Derived (from `createdAt`) |
| Recently created societies | GET `/societies?sort=createdAt,desc&size=5` | SA | Implemented | Wired |
| Recent platform activity | GET `/audit-logs?size=8` (no `societyId` → all) | SA (`AUDIT_VIEW`) | Implemented | Wired |
| Today's visitors (platform-wide) | — | SA | **Missing** | Not available |
| Open complaints (platform-wide) | — | SA | **Missing** | Not available |
| Visitor activity trend (platform-wide) | — | SA | **Missing** | Not available |
| Pending administrative approvals | — | SA | **Missing** (no such concept in backend) | Not available |

## 3. Society admin dashboard (`/society/dashboard`)

| Widget | Source | Role | Backend | Frontend |
| --- | --- | --- | --- | --- |
| Total flats, occupied flats, active residents, active guards / on duty, visitors today, inside now, pending visitor approvals, deliveries today, pending deliveries, open / in-progress complaints, pending resident requests, staff inside | GET `/admin/dashboard` | AD (`REPORT_VIEW`) | Implemented | Wired |
| Total towers | GET `/towers` (array length) | AD | Implemented | Wired |
| Daily visitor entries / weekly trend | GET `/reports/visitors?from&to` (`daily[]`) | AD | Implemented | Wired |
| Complaint status distribution | GET `/reports/complaints` (`byStatus`) | AD | Implemented | Wired |
| Delivery activity | GET `/reports/deliveries` (`daily[]`) | AD | Implemented | Wired |
| Recent visitors | GET `/visitors?scope=HISTORY&size=6` | AD (`VISITOR_LOG_VIEW`) | Implemented | Wired |
| Pending resident approvals | GET `/residents?status=PENDING&size=5` | AD (`RESIDENT_VIEW`) | Implemented | Wired |
| Latest complaints | GET `/complaints?sort=createdAt,desc&size=5` | AD | Implemented | Wired |
| Recent notices | GET `/notices?includeDrafts=true&size=4` | AD | Implemented | Wired |
| Security gate activity | GET `/visitors?scope=INSIDE` + `/deliveries?scope=ACTIVE` | AD | Implemented | Wired |

## 4. Society management (SA)

| Feature | Method & path | Request → Response | Role | Backend | Frontend |
| --- | --- | --- | --- | --- | --- |
| List / search / filter / sort | GET `/societies?q&status&page&size&sort` | → `Page<SocietyResponse>` | SA, AD (own) | Implemented | Wired |
| Create | POST `/societies` | `CreateSocietyRequest` | SA | Implemented | Wired |
| Details | GET `/societies/{id}` | → `SocietyResponse` | SA, AD | Implemented | Wired |
| Edit | PUT `/societies/{id}` | `UpdateSocietyRequest` | SA, AD (`SOCIETY_UPDATE`) | Implemented | Wired |
| Activate / deactivate, subscription | PATCH `/societies/{id}/status` | `{status,subscriptionPlan,subscriptionValidUntil,reason}` | SA | Implemented | Wired |
| List admins | GET `/societies/{id}/admins` | → `MemberResponse[]` | SA, AD | Implemented | Wired |
| Assign admin | POST `/societies/{id}/admins` | `{name,mobile,countryCode,email}` | SA | Implemented | Wired |
| Remove admin | DELETE `/societies/{id}/admins/{userId}` | 204 | SA | Implemented | Wired |
| Onboarding status | GET `/admin/dashboard?societyId=` (towers/flats/guards counts) | | SA | Implemented | Derived (checklist from counts) |

## 5. Towers, wings, floors, flats (AD, `STRUCTURE_MANAGE`)

| Feature | Method & path | Backend | Frontend |
| --- | --- | --- | --- |
| Tower list (with wings) | GET `/towers` | Implemented | Wired |
| Add / edit tower (incl. floor count, status) | POST `/towers`, PUT `/towers/{id}` | Implemented | Wired |
| Wing list / add | GET/POST `/towers/{id}/wings` | Implemented | Wired |
| Edit / delete wing | — | **Missing** | Not available |
| Floor management | `floorCount` on tower, `floorNumber` on flat | Implemented (no floor entity) | Wired |
| Flat list, search, tower/wing/status filters, sort | GET `/flats?towerId&wingId&status&q&page&size&sort` | Implemented | Wired |
| Occupancy per flat in lists | GET `/residents?status=ACTIVE` (all pages, cached) | `GET /flats` sends `occupants: null` | Derived (found during live testing) |
| Occupancy filter (occupied / vacant) | — | **Missing** server filter | Not offered |
| Add flat (duplicate → 409 `FLAT_NUMBER_TAKEN`) | POST `/flats` | Implemented | Wired |
| Bulk create (existing skipped) | POST `/flats/bulk` | Implemented | Wired |
| Edit flat | PUT `/flats/{id}` | Implemented | Wired |
| Flat status | PATCH `/flats/{id}/status` | Implemented | Wired |
| Flat details with occupants | GET `/flats/{id}` (only endpoint that returns `occupants`) | Implemented | Live-verified |
| Occupancy history | GET `/flats/{id}/occupancy-history` | Implemented | Wired |
| Flat assignment | via residents (POST `/residents`, `/transfer`) | Implemented | Wired |

## 6. Residents (AD, `RESIDENT_VIEW` / `RESIDENT_MANAGE`)

| Feature | Method & path | Backend | Frontend |
| --- | --- | --- | --- |
| All residents (search name/mobile/flat, status, tower filter, sort) | GET `/residents` | Implemented | Wired |
| Pending approvals | GET `/residents?status=PENDING` | Implemented | Wired |
| Add resident (to a flat) | POST `/residents` | Implemented | Wired |
| Details (incl. family members) | GET `/residents/{id}` | Implemented | Wired |
| Edit (name, email, occupancy, primary) | PUT `/residents/{id}` | Implemented | Wired |
| Approve / reject | POST `/residents/{id}/approve`, `/reject` | Implemented | Wired |
| End membership (move-out) | POST `/residents/{id}/end` | Implemented | Wired |
| Transfer to another flat | POST `/residents/{id}/transfer` | Implemented | Wired |
| Flat assignments of one person | GET `/residents?q=<mobile>` (memberships share `userId`) | Implemented | Derived |
| Activate / deactivate user account | PATCH `/users/{userId}/status` | Implemented (SA only) | Wired (SA only) |
| Add / remove family members as admin | — | **Missing** (only `/residents/me/family-members` for residents) | Read-only list |
| Resident activity summary | — | **Missing** (no per-resident activity endpoint) | Shows the flat's recent visitors via `GET /visitors?flatId=` |

Mobile numbers are masked in lists (`98•••••210`) and shown in full only on the details page.

## 7. Security guards & gates (AD, `GUARD_MANAGE` / `GATE_MANAGE`)

| Feature | Method & path | Backend | Frontend |
| --- | --- | --- | --- |
| Guard list (search, status, sort) | GET `/guards` | Implemented | Wired |
| Add guard (+ optional gate & shift) | POST `/guards` | Implemented | Wired |
| Edit guard (name, code, agency, permissions) | PUT `/guards/{id}` | Implemented | Wired |
| Activate / deactivate | PATCH `/guards/{id}/status` | Implemented | Wired |
| Gate + shift assignment / reassignment | POST `/guards/{id}/assignments` | Implemented | Wired |
| Assignment history | GET `/guards/{id}/assignments` | Implemented | Wired |
| Activity history | GET `/guards/{id}/activity` | Implemented | Wired |
| Gate list / add / edit / status | GET/POST `/gates`, PUT `/gates/{id}`, PATCH `/gates/{id}/status` | Implemented | Wired |

## 8. Visitors (AD, `VISITOR_LOG_VIEW`) — read-only

| Feature | Method & path | Backend | Frontend |
| --- | --- | --- | --- |
| All visitors | GET `/visitors?scope=HISTORY` | Implemented | Wired |
| Today's visitors | GET `/visitors?scope=HISTORY&from=<start of today>` | Implemented | Wired |
| Pending approvals | GET `/visitors?scope=PENDING` | Implemented | Wired |
| Approved / rejected | GET `/visitors?status=APPROVED\|REJECTED` | Implemented | Wired |
| Currently inside | GET `/visitors?scope=INSIDE` | Implemented | Wired |
| Entry/exit history | GET `/visitors?status=CHECKED_OUT` + `history[]` per visitor | Implemented | Wired |
| Visitor details + immutable timeline | GET `/visitors/{id}` | Implemented | Wired |
| Pre-approved invitations | GET `/visitor-invitations` | Implemented | Wired |
| Filters: search, from-date, flat, display status | `q`, `from`, `flatId`, `status` | Implemented | Wired |
| Filters: to-date, gate, visitor type, approval / movement status | — | **Missing** | Not offered |
| Live updates | polling every 15 s | No push to web | Wired (polling) |
| Approve / reject / entry / exit from admin | — | Not allowed by design (resident / guard only) | Not offered |

## 9. Deliveries (AD, `DELIVERY_LOG_VIEW`) — read-only

| Feature | Method & path | Backend | Frontend |
| --- | --- | --- | --- |
| All / pending / active (inside or approved) | GET `/deliveries?scope=HISTORY\|PENDING\|ACTIVE` | Implemented | Wired |
| Today's deliveries | GET `/deliveries?from=<start of today>` | Implemented | Wired |
| Details + status history | GET `/deliveries/{id}` | Implemented | Wired |
| Delivery report | GET `/reports/deliveries` | Implemented | Wired |
| Filters: category, gate, status | — | **Missing** server filters | Not offered |

## 10. Domestic help (AD, `STAFF_VIEW` / `STAFF_MANAGE`)

| Feature | Method & path | Backend | Frontend |
| --- | --- | --- | --- |
| Staff list (search, presence, category) | GET `/domestic-staff` | Implemented | Wired |
| Register / edit (incl. flat assignment) | POST `/domestic-staff`, PUT `/domestic-staff/{id}` | Implemented | Wired |
| Activate / deactivate | PATCH `/domestic-staff/{id}/status` | Implemented | Wired |
| Photo upload | POST `/domestic-staff/{id}/photo` (multipart) | Implemented | Wired |
| Profile + current check-in status | GET `/domestic-staff/{id}` | Implemented | Wired |
| Attendance history | GET `/domestic-staff/{id}/attendance` | Implemented | Wired |

## 11. Complaints (AD, `COMPLAINT_MANAGE`)

| Feature | Method & path | Backend | Frontend |
| --- | --- | --- | --- |
| All / open / in-progress / resolved / closed | GET `/complaints?status&category&q&page&size&sort` | Implemented | Wired |
| Details, attachments (signed URLs), history, comments | GET `/complaints/{id}` | Implemented | Wired |
| Update status (+ remarks), valid transitions only | PATCH `/complaints/{id}/status` | Implemented | Wired |
| Assign to an admin / set remarks | PUT `/complaints/{id}` (`assignedToUserId`, `adminRemarks`) | Implemented | Wired (assignees from GET `/societies/{id}/admins`) |
| Add comment (public or internal) | POST `/complaints/{id}/comments` | Implemented | Wired |

## 12. Notices (AD, `NOTICE_MANAGE`)

| Feature | Method & path | Backend | Frontend |
| --- | --- | --- | --- |
| List (incl. drafts, category filter) | GET `/notices?includeDrafts=true&category` | Implemented | Wired |
| Create (draft or publish now) | POST `/notices` | Implemented | Wired |
| Edit | PUT `/notices/{id}` | Implemented | Wired |
| Publish draft | POST `/notices/{id}/publish` | Implemented | Wired |
| Delete | DELETE `/notices/{id}` | Implemented | Wired |
| Attachments | POST `/notices/{id}/attachments` (multipart `file`, `name`) | Implemented | Wired |
| Target audience (all / residents / guards / towers) | `audience`, `towerIds` | Implemented | Wired |
| Scheduled publish date | — | **Missing** (`publishedAt` is set when published) | Not offered |

## 13. Reports (AD, `REPORT_VIEW`)

| Report | Method & path | Backend | Frontend |
| --- | --- | --- | --- |
| Visitor activity | GET `/reports/visitors?from&to` | Implemented | Wired |
| Delivery activity | GET `/reports/deliveries?from&to` | Implemented | Wired |
| Complaint summary | GET `/reports/complaints?from&to` | Implemented | Wired |
| Guard activity | GET `/guards` + `/guards/{id}/activity` | Implemented | Wired (per guard) |
| Society occupancy | GET `/admin/dashboard` + `/towers` + `/flats` | Implemented | Wired / Derived per tower |
| CSV export | — | n/a | Derived (browser export of data already loaded for this admin) |
| PDF export | — | n/a | Browser print stylesheet ("Print / Save as PDF") |
| Platform reports (SA) | `/platform/stats`, `/audit-logs`, society reports with `societyId` | Implemented | Wired |

## 14. Users & permissions

| Feature | Method & path | Role | Backend | Frontend |
| --- | --- | --- | --- | --- |
| Society admins of a society | GET `/societies/{id}/admins` | SA, AD | Implemented | Wired |
| Create / assign society admin | POST `/societies/{id}/admins` | SA | Implemented | Wired |
| Remove admin from society | DELETE `/societies/{id}/admins/{userId}` | SA | Implemented | Wired |
| Activate / deactivate admin account | PATCH `/users/{id}/status` | SA | Implemented | Wired |
| Edit another admin's name / email | — | — | **Missing** | Not available |
| List all admins across societies | — | — | **Missing** | Per-society list instead |
| View role permissions | — | — | **Missing** (no API) | Static read-only table copied from migration V8, labelled as such |
| Role editing | — | — | Not provided (by design) | Not offered |

## 15. Settings

| Feature | Method & path | Role | Backend | Frontend |
| --- | --- | --- | --- | --- |
| Admin profile | GET/PATCH `/users/me` | any | Implemented | Wired |
| Society information | GET/PUT `/societies/{id}` | AD | Implemented | Wired |
| Visitor & delivery rules | GET/PUT `/societies/{id}/settings` | AD | Implemented | Wired |
| Gate configuration | `/gates` | AD | Implemented | Wired |
| Notification preferences | GET/PUT `/users/me/notification-preferences` | any | Implemented | Wired |
| Notifications bell | GET `/notifications`, `/unread-count`, POST `/{id}/read`, `/read-all` | any | Implemented | Wired |
| Platform settings | GET/PUT `/platform/settings` | SA | Implemented | Wired |
| Appearance (theme, density) | — | — | n/a | Local UI preference (`localStorage`) |
| Account security (sign out everywhere) | — | — | **Missing** (logout revokes one session only) | Sign out of this browser |
| Audit log | GET `/audit-logs` | AD, SA | Implemented | Wired |

## Live verification (12 Nov 2026, local backend `dev` profile)

| What | How | Result |
| --- | --- | --- |
| All pages, both roles | Browser walkthrough with `VITE_USE_MOCK=false` (25 society pages, 9 platform pages) | No console errors or failed requests after one fix (flat occupants) |
| Response shapes | 40 GET endpoints compared field by field, live vs. mock | Same fields and types; only data-dependent null/value differences |
| Visitor workflow | Guard creates → resident approves → guard entry → guard exit; admin reads each state | Live-verified, incl. admin approval refused (403) and duplicate entry (409) |
| Deliveries | Guard registers a courier delivery (auto-approved), entry, exit; admin reads it | Live-verified |
| Complaints | Resident raises; admin IN_PROGRESS with remarks, internal comment, RESOLVED, CLOSED; invalid transition 409 | Live-verified |
| Notices | Draft hidden from residents; visible after publish; gone after delete | Live-verified |
| Access control | Resident token on admin dashboard 403; unknown `X-Society-Id` 403; unknown id 404 | Live-verified |

| Society-admin writes | Dashboard API modules run in the browser against the live server; changes reverted where possible | 32 / 32 (society, settings, towers, flats incl. bulk and duplicates, residents add / edit / transfer / end, guards, gates, staff, staff photo upload, notice attachment upload, preferences, profile, token rotation and reuse detection) |
| Super-admin writes | Same method | 9 / 9 (platform settings, subscription plan, admins list, user status, duplicate society code, platform-wide audit, society context error) |

Everything marked **Wired** above has now been exercised against the live API. Not run live, because the backend cannot
delete what they create: creating a society and assigning a new society administrator (tested against the mock).
