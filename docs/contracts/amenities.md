# Amenity booking: proposed API contract

Status: **proposal, written by the dashboard team on 2026-11-30.** Nothing here exists yet: not in the Spring Boot
backend and not in the Flutter app, and this repo's landing page still lists amenity booking as "Planned"
(`src/features/landing/pages/LandingPage.tsx:75`). The admin dashboard is built against this contract on its mock API
only (`src/mocks/handlers/amenities.ts`). Please review it with the backend and Flutter teams before either builds
against it; the dashboard will follow whatever is agreed.

It follows the conventions in `docs/BACKEND_API_ANALYSIS.md`: base `/api/v1`, no envelope, Spring `Page`,
`X-Society-Id`, the standard error body, UUID ids, `UPPER_SNAKE_CASE` enums, instants in UTC, and `LocalDate` /
`LocalTime` in the society's local time.

## Concepts

- An **amenity** is a bookable place: clubhouse hall, gym, pool, tennis court, and so on.
- Its **time slots** come from its configuration: open days, opening hours and slot length. For example, 09:00–22:00
  with 120-minute slots gives 09:00, 11:00, 13:00, 15:00, 17:00 and 19:00. A slot that would run past closing time
  is not offered (here 21:00–23:00).
- **Capacity** is how many bookings one slot can hold at once: 1 for exclusive use (party hall), more for shared use
  (gym). There is no separate head count for capacity; `guests` is only for information.
- **Blackout dates** close an amenity for whole days (maintenance, society function).
- A **booking** reserves one slot on one date for one flat. With `requiresApproval` it starts `PENDING` and an admin
  approves or rejects it. Without approval it is `APPROVED` straight away (if the slot has room).
- **Money** uses the existing `Money` DTO (`{ "amount": "1500.00", "currency": "INR" }`, decimal string, as in
  parking). The dashboard never does arithmetic on it. `null` means free.

## Amenity

```json
{
  "id": "uuid",
  "name": "Clubhouse hall",
  "description": "Air-conditioned hall for up to 80 guests",
  "capacity": 1,
  "openDays": ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"],
  "openTime": "09:00",
  "closeTime": "22:00",
  "slotMinutes": 120,
  "advanceBookingDays": 30,
  "charge": { "amount": "1500.00", "currency": "INR" },
  "requiresApproval": true,
  "status": "ACTIVE",
  "blackoutDates": [{ "date": "2026-12-24", "reason": "Society Christmas party" }],
  "upcomingBookings": 4,
  "totalBookings": 37,
  "createdAt": "instant",
  "updatedAt": "instant"
}
```

| Field | Rule |
| --- | --- |
| `name` | 2–60 characters, unique in the society (ignoring case) → 409 `AMENITY_NAME_TAKEN` on `name` |
| `description` | ≤ 300 characters, optional |
| `capacity` | 1–500 |
| `openDays` | 1–7 distinct `DayOfWeek` values |
| `openTime`, `closeTime` | `HH:mm`, `openTime < closeTime`, the same day (no overnight slots) |
| `slotMinutes` | One of 15, 30, 45, 60, 90, 120, 180, 240, at most the opening span |
| `advanceBookingDays` | 1–180: residents can book from today up to this many days ahead |
| `charge` | `null` (free) or an amount ≥ 0 with at most 2 decimals, per slot |
| `requiresApproval` | boolean |
| `status` | `ACTIVE` / `INACTIVE` (`ActiveStatus`). Inactive amenities take no new bookings |
| `upcomingBookings` | `PENDING` + `APPROVED` bookings from today onwards (read-only) |
| `totalBookings` | All bookings ever made, any status (read-only; decides whether delete is allowed) |

Changing hours or slot length does not move existing bookings: they keep their times.

## Amenity endpoints (admin: `SOCIETY_ADMIN` of the `X-Society-Id` society)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/amenities?status=&page=&size=` | All amenities of the society, by name. Residents would only see `ACTIVE` ones |
| GET | `/api/v1/amenities/{id}` | 404 `AMENITY_NOT_FOUND` (also for another society's amenity) |
| POST | `/api/v1/amenities` | Body `AmenityRequest`: `name, description, capacity, openDays, openTime, closeTime, slotMinutes, advanceBookingDays, requiresApproval` and **`chargeAmount`** (decimal string such as `"1500"` or `"1500.50"`, or `null` for free; field errors use this name), like parking rate amounts. New amenities are `ACTIVE`. 201 + amenity |
| PUT | `/api/v1/amenities/{id}` | Same body |
| PATCH | `/api/v1/amenities/{id}/status` | Existing `StatusRequest` `{ "status": "ACTIVE" \| "INACTIVE", "reason"? }`. Deactivating keeps all bookings: approved ones still stand, and the admin decides what to do with them |
| DELETE | `/api/v1/amenities/{id}` | **Only when `totalBookings` is 0.** Otherwise 409 `AMENITY_HAS_BOOKINGS` ("deactivate it instead"). Amenities with booking history are never hard-deleted |
| GET | `/api/v1/amenities/{id}/slots?date=` | The slots of one date: `[{ "startTime": "09:00", "endTime": "11:00", "approved": 1, "pending": 2, "capacity": 1, "available": false }]`. An empty list on a closed day or a blackout date |
| POST | `/api/v1/amenities/{id}/blackouts` | `{ "date": "2026-12-24", "reason": "…" }`. Reason 1–100 characters, date today or later. 409 `BLACKOUT_EXISTS`. 409 `BLACKOUT_HAS_BOOKINGS` when approved bookings exist that day (the message gives the count; reject them first) |
| DELETE | `/api/v1/amenities/{id}/blackouts/{date}` | 404 when that date is not blacked out |

## Booking

```json
{
  "id": "uuid",
  "amenity": { "id": "uuid", "name": "Clubhouse hall" },
  "flat": { "id": "uuid", "tower": "A", "wing": null, "number": "1204", "label": "A-1204" },
  "bookedBy": { "name": "Aarav Mehta", "mobile": "9876543210" },
  "date": "2026-12-05",
  "startTime": "18:00",
  "endTime": "20:00",
  "guests": 40,
  "note": "Birthday party",
  "status": "PENDING",
  "charge": { "amount": "1500.00", "currency": "INR" },
  "slot": { "approved": 0, "capacity": 1 },
  "decidedBy": null,
  "decidedAt": null,
  "rejectionReason": null,
  "createdAt": "instant"
}
```

Statuses: `PENDING` → `APPROVED` or `REJECTED`. `PENDING` / `APPROVED` → `CANCELLED` (by the resident; not part of the
admin contract). `charge` is the amenity's charge copied at booking time. `slot` is the live occupancy of that date and
time: `approved` bookings against `capacity`.

## Booking endpoints (admin)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/amenity-bookings?status=&amenityId=&from=&to=&page=&size=` | `from` / `to` are inclusive `LocalDate`s on `date`. Sorted by date and start time; `PENDING` oldest request first when `status=PENDING` |
| GET | `/api/v1/amenity-bookings/{id}` | 404 `BOOKING_NOT_FOUND` |
| POST | `/api/v1/amenity-bookings/{id}/approve` | Only `PENDING`, else 409 `BOOKING_NOT_PENDING`. **Double-booking guard:** 409 `SLOT_FULL` when the slot already has `capacity` approved bookings. This must be checked in the same transaction as the update (row lock or unique constraint per slot seat), so two admins approving at once cannot both succeed. Also 409 `AMENITY_INACTIVE`, `DATE_BLACKED_OUT`, `BOOKING_IN_PAST` |
| POST | `/api/v1/amenity-bookings/{id}/reject` | `{ "reason": "…" }`, required, 1–200 characters. Only `PENDING`, else 409 `BOOKING_NOT_PENDING` |

Approve and reject send `AMENITY_BOOKING_UPDATE` to the flat's residents (reject includes the reason). New
`PENDING` bookings send `AMENITY_BOOKING_REQUEST` to the society's admins. Both are new notification types, and
`AMENITY_BOOKING` is a new `referenceType`.

## Resident side (for the Flutter team; not used by the dashboard)

Suggested so both apps agree:

- `GET /api/v1/amenities` (active only)
- `GET /api/v1/amenities/{id}/slots?date=`
- `POST /api/v1/amenity-bookings` `{ amenityId, flatId, date, startTime, guests, note? }`. Validates open day, slot
  start, advance window and blackout. The same `SLOT_FULL` guard applies when no approval is needed.
- `GET /api/v1/amenity-bookings/mine`
- `POST /api/v1/amenity-bookings/{id}/cancel`

Payment for paid slots is out of scope here: the charge is shown and collected offline, as for parking office payments.

## Permissions

Placeholders used by the dashboard until the backend names them (`src/utils/permissions.ts` § PROPOSED):
`AMENITY_VIEW`, `AMENITY_MANAGE` (amenities, slots, blackouts), `AMENITY_BOOKING_MANAGE` (approve / reject).
