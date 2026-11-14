# Missing parking backend APIs

Parking features from the admin brief that the Spring Boot backend (V9) does not support. Nothing was added to the
backend (read only). For each gap the dashboard **does not invent data**: the control is left out or the screen says
"not available". Each item has a proposed contract for the backend team. General Phase 1 gaps stay in
[MISSING_BACKEND_APIS.md](MISSING_BACKEND_APIS.md).

## High priority

### MP-3 · Slot status filter

`GET /parking/slots` filters by area, usage, vehicle type and operational status only. The "Available / Allocated /
Occupied / Reserved" views load up to 2,000 slots (4 × 500) and split them in the browser by the server's own
`status` and flags; above that the page warns that the view is incomplete.

Proposed: `GET /parking/slots?status=AVAILABLE|OCCUPIED|RESERVED|BLOCKED&allocated=true|false&occupied=true|false`.

### MP-7 · Session status filter

`GET /parking/sessions` has `scope` (`ACTIVE`, `OVERSTAY`, `HISTORY` = all) but no way to ask for completed or
cancelled sessions only. "Completed paid parking" therefore shows all paid sessions with a status column.

Proposed: `status=ACTIVE|COMPLETED|CANCELLED` (repeatable) on `GET /parking/sessions`.

### MP-10 · Daily entry series

`GET /parking/reports/sessions` returns totals and one page of sessions, not a daily series. The "Daily vehicle
entries" and "Weekly parking usage" charts are built from up to 1,000 sessions of the range and say so when the
range holds more.

Proposed: add `daily: [{ date, entries, exits, byCategory: {…} }]` to `SessionsReport`.

### MP-2 · Vehicle type filter on vehicles

`GET /vehicles` has `q, category, status, flatId, active`. Proposed: `vehicleType=CAR|BIKE|SCOOTER|OTHER`.

## Medium priority

### MP-1 · Platform-wide parking overview (super admin)

Parking reports are per society (`X-Society-Id`). The platform society detail page shows one society at a time.

Proposed: `GET /platform/parking/summary` → `[{ societyId, societyName, totalSlots, available, vehiclesInside,
registeredVehicles, revenueThisMonth: Money }]` (`PLATFORM_STATS_VIEW`).

### MP-5 · Visitor parking filters

`GET /parking/visitor-requests` filters only by `status`. Proposed: `q` (vehicle number / visitor name),
`from` / `to` (expected arrival), `flatId`. Same `q`, `from`, `to`, `flatId` on `GET /parking/requests`, plus
`excludeType` so the resident-request list can leave out visitor parking.

### MP-6 · Gate filter on sessions

`SessionResponse` has `entryGate` / `exitGate` but the list cannot filter by gate. Proposed: `gateId` on
`GET /parking/sessions` and `GET /parking/reports/sessions`.

### MP-11 · Occupancy trend

Occupancy is live only (`/parking/reports/occupancy`). Proposed: `GET /parking/reports/occupancy-trend?from&to&areaId`
→ `[{ date, peakOccupied, averageOccupied, inService }]` (hourly or daily snapshots).

### MP-12 · Report filters

The brief asks for parking area, vehicle type and payment status filters on reports. Proposed: `areaId`,
`vehicleType` on `/parking/reports/sessions` and `/occupancy`; `method`, `purpose` on `/parking/reports/revenue`;
`q` (vehicle number) and `method` on `GET /parking/payments`.

### MP-9 · Receipt document

Receipts are JSON (`GET /parking/receipts/{id}`). The dashboard renders the server's receipt and offers the browser's
print / save as PDF. Proposed: `GET /parking/receipts/{id}.pdf` (signed, like `/files/{id}`), including society
address and GSTIN.

`ReceiptResponse` also has no society address, entry/exit times or payment method; the receipt page fills these
from the linked payment and session (both server records), never from local guesses. Proposed: add
`societyAddress, method, entryAt, exitAt, durationMinutes, rateName` to `ReceiptResponse`.

## Low priority

### MP-4 · Last activity per slot

`SlotResponse` has the current occupant (`occupiedBy`) but not the last movement. Proposed: `lastActivity:
{ type: ENTRY|EXIT, at, vehicleNumber }` on `GET /parking/slots/{id}`.

### MP-8 · Rate history

`PATCH /parking/rates/{id}` changes a rate in place (running sessions keep a snapshot). Proposed:
`GET /parking/rates/{id}/history` → `[{ changedAt, changedBy, changes: {field: [old, new]} }]` (the audit log already
has `PARKING_RATE_UPDATED`; a typed endpoint would avoid parsing audit details).

### MP-13 · Server-side exports

Exports are CSV files built in the browser from loaded data (one page of a list, or a full report). Proposed:
`GET /parking/reports/{sessions|revenue|payments}.csv?from&to` for large ranges.

### MP-14 · Live events

No WebSocket / SSE (same as Phase 1). Entry/exit views poll every 15 s and show "updated at". Proposed:
`GET /api/v1/events` (SSE) with `{ type: PARKING_ENTRY|PARKING_EXIT|…, referenceId }`.

## Not gaps (by design)

- **Admin entry/exit override** — gate writes are GUARD only; the dashboard can only cancel a wrong entry.
- **Online payments** — `ONLINE` is not operational (no provider; `onlinePaymentEnabled=false`). The settings page
  shows this as unavailable; nothing pretends a payment succeeded.
- **Resident-side actions** (register own vehicle, submit, create visitor parking) — mobile app only.
- **Pricing in the browser** — every amount comes from the server (quotes, session charges, payments).
