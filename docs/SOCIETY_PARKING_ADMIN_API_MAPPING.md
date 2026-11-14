# Society & parking — admin screen ↔ API mapping

Every path is under `/api/v1`, taken from the Java controllers (not from the brief's proposed paths). Request and
response names are the Java records in `ParkingDtos`, `VehicleDtos`, `PaymentDtos`, `ParkingReportDtos`; the
TypeScript copies are in `src/features/parking/types.ts`.

**Integration status legend**

| Status | Meaning |
| --- | --- |
| Wired · mock-tested | The screen calls the real path with the real DTO. Exercised against the in-browser mock (and in Vitest). **Not yet verified against the live backend** |
| Not available | No backend endpoint. The UI shows "Not available" or leaves the control out — see [MISSING_PARKING_BACKEND_APIS.md](MISSING_PARKING_BACKEND_APIS.md) |

Permissions are the backend's (`@PreAuthorize` role + service permission). The UI uses them only to hide controls.
"Admin" = `SOCIETY_ADMIN` of the selected society or `SUPER_ADMIN` with a society selected (`X-Society-Id`).

## 1. Society management

| Feature | Before | Screen | Method · path | Request → response | Permission | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Society list / create / edit / status / admins | Existing | `/admin/societies…` | unchanged | unchanged | `PLATFORM_*` | Existing, verified live 12 Nov |
| Parking summary on society details (super admin) | New | `/admin/societies/:id` | `GET /societies/{id}/parking/settings` | → `ParkingSettingsResponse` (`capacity`) | `SOCIETY_VIEW` | Wired · mock-tested |
| Parking counts on society details | New | `/admin/societies/:id`, `/society/settings` | `GET /parking/reports/overview` with `X-Society-Id: {id}` | → `Overview` | `PARKING_REPORT_VIEW` | Wired · mock-tested |
| Society dashboard parking cards | New | `/society/dashboard` | `GET /parking/reports/overview` | → `Overview` | `PARKING_REPORT_VIEW` | Wired · mock-tested |
| Platform-wide parking report | — | — | none | — | — | Not available (MP-1) |

## 2. Society parking settings — `/society/parking/settings`

| Action | Method · path | Request → response | Permission | Status |
| --- | --- | --- | --- | --- |
| Load | `GET /societies/{societyId}/parking/settings` | → `ParkingSettingsResponse` | `SOCIETY_VIEW` | Wired · mock-tested |
| Save (full replacement, confirmation dialog) | `PUT /societies/{societyId}/parking/settings` | `ParkingSettingsRequest` (all fields) → `ParkingSettingsResponse` | `PARKING_SETTINGS_MANAGE` | Wired · mock-tested |

Fields: `visitorParkingEnabled, visitorParkingAutoApprove, maxVisitorParkingHours (1–168), paidParkingEnabled,
externalPaidParkingAllowed, freeGraceMinutes (0–240), maxVehiclesPerFlat (1–20), maxTemporaryPermitDays (1–365),
residentEntryRequiresPermit, paymentRequiredBeforeExit, emergencyOverrideAllowed, vehicleNumberFormat
(INDIA|GENERIC), allowedVehicleTypes[] ([] = all), acceptedPaymentMethods[] (manual only; [] = all), currency (ISO
4217), rules[] (≤30 × 200)`. Read-only: `onlinePaymentEnabled` (always false), `capacity`, `updatedAt`.

Brief items without a backend field (shown as "not available", not invented): reserved staff parking as a setting
(use slots with usage `STAFF`/`RESERVED` instead), separate entry/exit policies beyond the flags above.

## 3. Vehicles — `/society/parking/vehicles`, `/society/parking/vehicles/:id`

| Action | Method · path | Request → response | Permission | Status |
| --- | --- | --- | --- | --- |
| List (tabs by category, approval queue, search, sort, status/active filters) | `GET /vehicles?q&category&status&flatId&active&page&size&sort` | → `Page<VehicleResponse>`; sort whitelist `registrationNumber, createdAt, updatedAt, registrationStatus` | `VEHICLE_MANAGE` | Wired · mock-tested |
| Details | `GET /vehicles/{id}` | → `VehicleResponse` (`registration`, `assignedSlot`, `activePermit`) | `VEHICLE_MANAGE` | Wired · mock-tested |
| Register (any category; approved immediately) | `POST /vehicles` | `CreateVehicleRequest` → `VehicleResponse` (201). 409 `VEHICLE_ALREADY_REGISTERED`, 422 `VEHICLE_LIMIT_REACHED`, 400 `INVALID_VEHICLE_NUMBER` / `VEHICLE_TYPE_NOT_ALLOWED` | `VEHICLE_MANAGE` | Wired · mock-tested |
| Edit / deactivate | `PATCH /vehicles/{id}` | `UpdateVehicleRequest` → `VehicleResponse` | `VEHICLE_MANAGE` | Wired · mock-tested |
| Approve | `POST /vehicles/{id}/approve` | `ReviewRequest {remarks?}` | `VEHICLE_MANAGE` | Wired · mock-tested |
| Reject / suspend (reason required) | `POST /vehicles/{id}/reject`, `/suspend` | `ReviewRequest {remarks}` | `VEHICLE_MANAGE` | Wired · mock-tested |
| Movement history | `GET /parking/sessions?vehicleId=` | → `Page<SessionResponse>` | `PARKING_LOG_VIEW` | Wired · mock-tested |
| Allocations / permits of the vehicle | `GET /parking/allocations?vehicleId=`; permit from `activePermit` | | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |
| Vehicle-type filter | none on `GET /vehicles` | | | Not available (MP-2) |
| Server export | none | | | Not available — page export (CSV) only |

Approval never lets a vehicle in by itself: entry still needs a guard verification (backend rule; stated in the UI).

## 4. Parking areas — `/society/parking/areas`, `/society/parking/areas/:id`

| Action | Method · path | Request → response | Permission | Status |
| --- | --- | --- | --- | --- |
| List with live counts | `GET /parking/areas?includeInactive=true` | → `AreaResponse[]` (array) | `PARKING_VIEW` | Wired · mock-tested |
| Details | `GET /parking/areas/{id}` | → `AreaResponse` | `PARKING_VIEW` | Wired · mock-tested |
| Create | `POST /parking/areas` | `CreateAreaRequest {code, name, level?, description?, usage, vehicleTypes[]}` → 201. 409 `PARKING_AREA_TAKEN` | `PARKING_INVENTORY_MANAGE` | Wired · mock-tested |
| Edit / activate / deactivate | `PATCH /parking/areas/{id}` | `UpdateAreaRequest {name?, level?, description?, usage?, vehicleTypes?, status?}` | `PARKING_INVENTORY_MANAGE` | Wired · mock-tested |
| Occupancy of the area | `GET /parking/reports/occupancy` (`areas[]`) | → `OccupancyReport` | `PARKING_REPORT_VIEW` | Wired · mock-tested |

## 5. Parking slots — `/society/parking/slots`, layout on the area page

| Action | Method · path | Request → response | Permission | Status |
| --- | --- | --- | --- | --- |
| List (area, usage, vehicle type, operational status, search) | `GET /parking/slots?areaId&usage&operationalStatus&vehicleType&q&page&size` (size ≤ 500) | → `Page<SlotResponse>` | `PARKING_INVENTORY_MANAGE` (admins; guards read too) | Wired · mock-tested |
| Available / allocated / occupied / reserved views | Same list, loaded completely (≤ 4 × 500) and split by the server's `status` / flags in the browser | | | Wired · mock-tested. A server `status` filter is missing (MP-3); the page says when the set is incomplete |
| Details panel | `GET /parking/slots/{id}` | → `SlotResponse` (`currentAllocation`, `occupiedBy`) | | Wired · mock-tested |
| Create | `POST /parking/slots` | `CreateSlotRequest {areaId, number, vehicleType, usage?, notes?}`. 409 `PARKING_SLOT_TAKEN`, `SLOT_NOT_SUITABLE` | `PARKING_INVENTORY_MANAGE` | Wired · mock-tested |
| Bulk create (≤ 500) | `POST /parking/slots/bulk` | `BulkCreateSlotsRequest {areaId, prefix, from, to, padding?, vehicleType, usage?}` → `SlotResponse[]` | `PARKING_INVENTORY_MANAGE` | Wired · mock-tested |
| Edit / reserve (`usage: RESERVED`) / out of service (+ reason) / back in service | `PATCH /parking/slots/{id}` | `UpdateSlotRequest` | `PARKING_INVENTORY_MANAGE` | Wired · mock-tested |
| Slot layout grid | Same list with `areaId`; schematic only (no coordinates stored) | | | Wired · mock-tested |
| Last activity per slot | none | | | Not available (MP-4) |

## 6. Allocations & permits — `/society/parking/allocations`, `/society/parking/permits`

| Action | Method · path | Request → response | Permission | Status |
| --- | --- | --- | --- | --- |
| List (status, type, flat, slot, vehicle) | `GET /parking/allocations?status&type&flatId&slotId&vehicleId&page&size` | → `Page<AllocationResponse>` | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |
| New allocation | `POST /parking/allocations` | `CreateAllocationRequest {slotId, allocationType, flatId?, vehicleId?, validFrom?, validUntil?, notes?, issuePermit?}`. 409 `ALLOCATION_CONFLICT`, `SLOT_OUT_OF_SERVICE`, `SLOT_NOT_SUITABLE` | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |
| Extend / change vehicle / suspend / resume / cancel | `PATCH /parking/allocations/{id}` | `UpdateAllocationRequest {validUntil?, vehicleId?, status?: REVOKED\|SUSPENDED\|ACTIVE, reason?, notes?}` | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |
| Reassign to another slot | `POST /parking/allocations/{id}/transfer` | `TransferAllocationRequest {slotId, flatId?, vehicleId?, reason?}` | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |
| Permits list | `GET /parking/permits?status&type&q&page&size` | → `Page<PermitResponse>` | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |
| Issue permit (not `PAID_MONTHLY`) | `POST /parking/permits` | `IssuePermitRequest` | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |
| Revoke permit | `POST /parking/permits/{id}/revoke` | `ReasonRequest {reason}` | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |

After every allocation write the slot, area, availability and report queries are invalidated (no cached
availability is trusted). 409 responses are shown with the server message and the slot list is refreshed.

## 7. Resident parking requests — `/society/parking/requests`, `/society/parking/requests/:id`

| Action | Method · path | Request → response | Permission | Status |
| --- | --- | --- | --- | --- |
| List (status tabs, type filter) | `GET /parking/requests?status&type&page&size` (includes `VISITOR_SLOT` unless `type` is set) | → `Page<RequestResponse>` | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |
| Details (vehicle, flat, preferred area, rate, quote for paid permits) | `GET /parking/requests/{id}` | → `RequestResponse` | | Wired · mock-tested |
| Free slots for the decision | `GET /parking/slots` (loaded fresh when the decision opens; the picker keeps slots that are free now and suit the request's usages and vehicle type) + `GET /parking/availability?usage&vehicleType&from&until` | → `Page<SlotResponse>`, `AvailabilityResponse` | | Wired · mock-tested |
| Approve (chosen slot or auto) | `POST /parking/requests/{id}/approve` | `DecideRequest {slotId?, remarks?}`. 409 `REQUEST_ALREADY_DECIDED`, `PARKING_UNAVAILABLE`, `ALLOCATION_CONFLICT` | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |
| Reject (remarks required) | `POST /parking/requests/{id}/reject` | `DecideRequest {remarks}` | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |

## 8. Visitor parking — `/society/parking/visitor-parking`

| Action | Method · path | Request → response | Permission | Status |
| --- | --- | --- | --- | --- |
| Requests by status | `GET /parking/visitor-requests?status&page&size` | → `Page<RequestResponse>` (`visitor` block) | `PARKING_ALLOCATION_MANAGE` / `PARKING_LOG_VIEW` | Wired · mock-tested |
| Approve / reject | `POST /parking/visitor-requests/{id}/approve`, `/reject` | `DecideRequest` | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |
| Active visitor vehicles, overstays | `GET /parking/sessions?scope=ACTIVE\|OVERSTAY&category=VISITOR` | → `Page<SessionResponse>` | `PARKING_LOG_VIEW` | Wired · mock-tested |
| Linked visitor record | `GET /visitors/{id}` (existing) via `visitor.visitorId` | | `VISITOR_LOG_VIEW` | Existing |
| Date filter, vehicle search on requests | none | | | Not available (MP-5) |

Creating visitor parking is a resident action (`POST /parking/visitor-requests`, RESIDENT only) and is not offered in
the admin dashboard.

## 9. Society-owned & common parking — `/society/parking/common`

| Action | Method · path | Status |
| --- | --- | --- |
| Society, staff, service, emergency vehicles | `GET /vehicles?category=SOCIETY\|STAFF\|SERVICE\|EMERGENCY` | Wired · mock-tested |
| Register a society vehicle | `POST /vehicles {category, ownerName, …}` | Wired · mock-tested |
| Assign a reserved slot / issue a permit | `POST /parking/allocations {allocationType: SOCIETY}` / `POST /parking/permits {type: SOCIETY\|STAFF\|SERVICE\|EMERGENCY}` | Wired · mock-tested |
| Reserved / common slot utilisation | `GET /parking/reports/occupancy` (`usages[]`) | Wired · mock-tested |
| Access history | `GET /parking/sessions?category=SOCIETY…` | Wired · mock-tested |

## 10. Entry / exit monitoring — `/society/parking/sessions`, `/society/parking/sessions/:id`

| Action | Method · path | Request → response | Permission | Status |
| --- | --- | --- | --- | --- |
| Statistics (inside, today's entries / exits, overstays, paid active) | `GET /guards/parking/dashboard` + `GET /parking/reports/overview` | → `GuardParkingDashboard`, `Overview` | Admin | Wired · mock-tested |
| Inside now / overstay / history (category, vehicle search, date range) | `GET /parking/sessions?scope&category&q&from&to&page&size` | → `Page<SessionResponse>` | `PARKING_LOG_VIEW` | Wired · mock-tested; polled every 15 s with "updated at" |
| Session details + timeline + charges | `GET /parking/sessions/{id}` | → `SessionResponse` (`history`) | | Wired · mock-tested |
| Cancel a wrongly recorded entry | `POST /parking/sessions/{id}/cancel` | `CancelSessionRequest {reason}` | `PARKING_ALLOCATION_MANAGE` | Wired · mock-tested |
| Gate filter | none | | | Not available (MP-6) |
| Admin entry/exit override | none (by design) | | | Not offered |

## 11. Paid parking & rates — `/society/parking/paid`, `/society/parking/rates`

| Action | Method · path | Request → response | Permission | Status |
| --- | --- | --- | --- | --- |
| Dashboard numbers | `GET /parking/reports/overview` (`revenueToday`, `revenueThisMonth`, `pendingPayments`, `pendingAmount`, `expiredPermits`, `overstays`), `GET /guards/parking/dashboard` (`activePaidSessions`) | | `PARKING_REPORT_VIEW` | Wired · mock-tested |
| Paid sessions (active / overstay / all) | `GET /parking/sessions?scope&paid=true` | | `PARKING_LOG_VIEW` | Wired · mock-tested |
| "Completed only" filter | none (`status` filter missing) | | | Not available (MP-7) — status column shown instead |
| Monthly permits | `GET /parking/permits?type=PAID_MONTHLY` | | | Wired · mock-tested |
| Rate plans (incl. inactive) | `GET /parking/rates?includeInactive=true&vehicleType&billingUnit&appliesTo` | → `RateResponse[]` | `PARKING_RATE_MANAGE` | Wired · mock-tested |
| Create | `POST /parking/rates` | `CreateRateRequest` → 201. 409 `RATE_CODE_TAKEN` | `PARKING_RATE_MANAGE` | Wired · mock-tested |
| Edit / activate / deactivate | `PATCH /parking/rates/{id}` | `UpdateRateRequest` (code, unit, vehicle type, audience are fixed after creation) | `PARKING_RATE_MANAGE` | Wired · mock-tested |
| Fee preview | `POST /parking/quotes {rateId, vehicleType?, from, until}` | → `QuoteResponse` (lines, subtotal, tax, total) | `PARKING_VIEW` | Wired · mock-tested. The browser never computes a fee |
| Rate history (versions) | none | | | Not available (MP-8) |

## 12. Payments & receipts — `/society/parking/payments`, `/payments/:id`, `/receipts/:id`

| Action | Method · path | Request → response | Permission | Status |
| --- | --- | --- | --- | --- |
| List (status tabs, purpose, date range) | `GET /parking/payments?status&purpose&sessionId&permitId&from&to&page&size` | → `Page<PaymentResponse>` | `PARKING_PAYMENT_MANAGE` / `PARKING_LOG_VIEW` | Wired · mock-tested |
| Details + history + receipt | `GET /parking/payments/{id}` | → `PaymentResponse` | | Wired · mock-tested |
| Find a session with charges outstanding | `GET /parking/sessions?q&paid=true` (vehicle number) | → `Page<SessionResponse>` (`charges.outstanding`) | `PARKING_LOG_VIEW` | Wired · mock-tested |
| Record office payment (session or permit) | `POST /parking/payments/manual` | `ManualPaymentRequest {sessionId\|permitId, method, reference?, payerName?, notes?, confirm?}` — no amount sent; the server uses its outstanding amount. 409 `PAYMENT_INVALID_STATE`, `NOTHING_TO_PAY`, 400 `PAYMENT_METHOD_NOT_ACCEPTED` | `PARKING_PAYMENT_MANAGE` | Wired · mock-tested |
| Charge preview before recording | `POST /parking/quotes {sessionId}` | → `QuoteResponse` | | Wired · mock-tested |
| Confirm pending | `POST /parking/payments/{id}/confirm` | `ConfirmPaymentRequest {method?, reference?}` | `PARKING_PAYMENT_MANAGE` | Wired · mock-tested |
| Mark failed / refund (reason) | `POST /parking/payments/{id}/fail`, `/refund` | `ReasonRequest` | `PARKING_PAYMENT_MANAGE` | Wired · mock-tested |
| Waive outstanding charge | `POST /parking/payments/waivers` | `WaiverRequest {sessionId\|permitId, reason}` | `PARKING_PAYMENT_MANAGE` | Wired · mock-tested |
| Receipt view / print | `GET /parking/receipts/{id}` (receipt or payment id) | → `ReceiptResponse` | | Wired · mock-tested. Print / "save as PDF" from the browser |
| Receipt file download (PDF) | none | | | Not available (MP-9) |
| Online gateway payments | `ONLINE` not available (no provider) | | | Not offered |

## 13. Reports & analytics — `/society/parking/reports`, `/society/parking/overview`

| Chart / card | Source | Status |
| --- | --- | --- |
| Slot counts, vehicles, sessions, pending payments, revenue today / month | `GET /parking/reports/overview` | Wired · mock-tested |
| Occupancy by area and by usage | `GET /parking/reports/occupancy` | Wired · mock-tested |
| Sessions by category, paid sessions, overrides, overstays, average duration | `GET /parking/reports/sessions?from&to&category&status` | Wired · mock-tested |
| Daily / monthly revenue, by method, by purpose, collected / refunded / waived / pending | `GET /parking/reports/revenue?from&to` | Wired · mock-tested |
| Payment status distribution | `GET /parking/payments?status=X&from&to&size=1` → `totalElements` per status | Wired · mock-tested |
| Visitor parking activity | `GET /parking/visitor-requests?status=X&size=1` per status + sessions report `byCategory.VISITOR` | Wired · mock-tested |
| Daily vehicle entries, weekly usage | Built from `GET /parking/sessions?from&to` pages (≤ 1,000 sessions); the chart says when the range has more | Wired · mock-tested; proper series missing (MP-10) |
| Occupancy trend over time | none | Not available (MP-11) |
| Area / vehicle-type / payment-status filters on reports | none | Not available (MP-12) |
| CSV export | Browser export of the loaded report data | Wired |

## 14. Notifications

| Item | Source | Status |
| --- | --- | --- |
| `PARKING_UPDATE` label, unread count, mark read | Existing `/notifications*` endpoints | Wired · mock-tested |
| Open related record | `referenceType` `VEHICLE, PARKING_REQUEST, PARKING_ALLOCATION, PARKING_PERMIT, PARKING_SESSION, PARKING_PAYMENT` → detail routes | Wired · mock-tested |
| Preference toggle | Existing `/users/me/notification-preferences` | Existing |

## 15. Guards (existing module, parking-related fix)

| Item | Path | Status |
| --- | --- | --- |
| `VEHICLE_ENTRY` toggle ("Vehicles & parking") in create / edit guard | `POST /guards`, `PUT /guards/{id}` `permissions[]` | Wired · mock-tested |
