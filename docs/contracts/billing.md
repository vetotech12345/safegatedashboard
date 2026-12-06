# Maintenance billing: proposed API contract

Status: **proposal, written by the dashboard team on 2026-11-30.** Nothing here exists yet: not in the Spring Boot
backend, not in the Flutter app, and this repo's landing page lists maintenance billing as "Planned"
(`src/features/landing/pages/LandingPage.tsx:77`). The admin dashboard runs it on its mock API only
(`src/mocks/handlers/billing.ts`). Please review it with the backend and Flutter teams first.

Conventions as in `docs/BACKEND_API_ANALYSIS.md` (base `/api/v1`, no envelope, Spring `Page`, `X-Society-Id`, the
standard error body, `UPPER_SNAKE_CASE`, `LocalDate` in the society's time zone). A billing period is a `YearMonth`
string, `"2026-11"`.

## Money

- On the wire, amounts use the existing `Money` DTO, `{ "amount": "2500.00", "currency": "INR" }`: a decimal string
  with exactly 2 places, as in parking and amenities. Request bodies send a decimal string `"2500"` / `"2500.50"`.
- **Nobody uses floating point.** The backend stores and adds `BigDecimal` (or integer paise); the dashboard converts
  decimal strings to integer paise for any sum or comparison (`src/utils/money.ts`) and back for display.
- Rounding: each bill line is rounded half-up to the paise once, when the bill is created. Totals are sums of lines.

## Rate configuration

```json
{
  "components": [
    { "code": "MAINT", "name": "Maintenance", "basis": "PER_SQFT", "rate": { "amount": "3.00", "currency": "INR" } },
    { "code": "SINKING", "name": "Sinking fund", "basis": "PER_FLAT", "rate": { "amount": "500.00", "currency": "INR" } }
  ],
  "dueDay": 10,
  "updatedAt": "instant",
  "updatedBy": "Nisha Rao"
}
```

| Field | Rule |
| --- | --- |
| `components` | 1–10. `code` 2–12 characters `[A-Z0-9_]`, unique; `name` 2–40 characters |
| `basis` | `PER_FLAT` (the rate is the line amount) or `PER_SQFT` (rate × the flat's `areaSqft`; a flat without an area gets no line for that component, and the preview lists it as a warning) |
| `rate` | ≥ 0, at most 2 decimals |
| `dueDay` | 1–28: bills are due on that day of the billed month |

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/billing/rate-config` | 404 `RATE_CONFIG_NOT_SET` before the first save |
| PUT | `/api/v1/billing/rate-config` | `{ components: [{ code, name, basis, rate: "3.00" }], dueDay }`. Changes apply to bills generated afterwards only |

## Bills

```json
{
  "id": "uuid",
  "number": "GREENWOOD-2026-11-0042",
  "flat": { "id": "uuid", "tower": "A", "wing": null, "number": "1204", "label": "A-1204" },
  "period": "2026-11",
  "issuedAt": "instant",
  "dueDate": "2026-11-10",
  "lines": [
    { "code": "MAINT", "name": "Maintenance", "description": "1,450 sq ft × ₹3.00", "amount": { "amount": "4350.00", "currency": "INR" } },
    { "code": "SINKING", "name": "Sinking fund", "description": "Per flat", "amount": { "amount": "500.00", "currency": "INR" } }
  ],
  "total": { "amount": "4850.00", "currency": "INR" },
  "paid": { "amount": "2000.00", "currency": "INR" },
  "balance": { "amount": "2850.00", "currency": "INR" },
  "status": "PARTIALLY_PAID",
  "overdue": true,
  "payments": [
    { "id": "uuid", "amount": { "amount": "2000.00", "currency": "INR" }, "mode": "UPI", "reference": "UPI/4321/8765",
      "paidOn": "2026-11-08", "recordedBy": "Nisha Rao", "recordedAt": "instant" }
  ]
}
```

`status` is `UNPAID`, `PARTIALLY_PAID` or `PAID`. `overdue` is true when `balance > 0` and `dueDate` is before today.
Payment `mode`: `CASH`, `UPI`, `BANK_TRANSFER`, `CHEQUE`, `CARD`.

### Generating a month (idempotent)

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/v1/billing/runs/preview` | `{ "period": "2026-11" }`. Computes, saves nothing. Response below |
| POST | `/api/v1/billing/runs` | `{ "period": "2026-11" }` plus the usual `Idempotency-Key` header. Creates a bill for every flat of the society **that has no bill for that period yet**. Response `{ period, created, skipped, total: Money }` |

Preview response:

```json
{
  "period": "2026-11", "dueDate": "2026-11-10",
  "bills": [{ "flat": { … }, "lines": [ … ], "total": Money }],
  "newBills": 166, "alreadyBilled": 2, "total": Money,
  "warnings": ["A-0101 has no area; Maintenance (per sq ft) is left out"]
}
```

**Idempotency is a data rule, not only a header:** the backend keeps a unique constraint on `(society, flat, period)`
and skips existing bills, so running the same month twice (two admins, a retry, a double click) never creates a second
bill for a flat. A second run returns `created: 0, skipped: <all>`. Errors: 400 `VALIDATION_FAILED` on `period`
(format, or more than one month in the future), 409 `RATE_CONFIG_NOT_SET`.

### Listing and paying

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/billing/bills?period=&status=&overdue=&flatId=&page=&size=` | Sorted by period (newest first), then flat |
| GET | `/api/v1/billing/bills/{id}` | 404 `BILL_NOT_FOUND` (also for another society's bill) |
| POST | `/api/v1/billing/bills/{id}/payments` | `{ "amount": "2000", "mode": "UPI", "reference": "…", "paidOn": "2026-11-08" }`. **Partial payments are allowed.** `amount` > 0 and ≤ the balance (400 on `amount`: "More than the balance of ₹…"); `reference` required except for `CASH` (≤ 60 characters); `paidOn` not in the future. 409 `BILL_ALREADY_PAID`. Returns the updated bill |

Removing or editing a recorded payment is out of scope (a reversal flow can come later).

### Defaulters

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/billing/defaulters?asOf=` | `asOf` defaults to today. One row per flat with an overdue balance on `asOf`, highest total first |

```json
[{ "flat": { … }, "overdueBills": 3, "oldestDueDate": "2026-08-10",
   "buckets": { "days0to30": Money, "days31to60": Money, "days61to90": Money, "days90plus": Money },
   "totalOverdue": Money }]
```

Ageing: days from the bill's `dueDate` to `asOf` (a bill due yesterday is 1 day overdue → `days0to30`). The whole
remaining balance of a bill goes into its bucket. Unpaid bills that are not yet due are not in this report.

## Notifications and permissions

New bills send `MAINTENANCE_BILL` to the flat's residents; a recorded payment sends `MAINTENANCE_PAYMENT` (new types,
`referenceType` `MAINTENANCE_BILL`). Residents would read their own bills with `GET /api/v1/billing/bills/mine`
(suggested for the Flutter team).

Permissions: the backend's V15 codes. `BILL_VIEW` (bills, defaulters), `BILL_CREATE` (rate configuration, generating
bills), `BILL_PAYMENT_RECORD` (recording a payment). V15 has no separate code for rate configuration; the dashboard
uses `BILL_CREATE` for it.
