# Mr Fix It REST API

Base path: `/api/v1`. Successful single-resource responses use `{ "data": ... }`; list responses include `data` and `meta` (`page`, `pageSize`, `total`, `pageCount`). Errors use `{ "error": { "code": "...", "message": "...", "details": [...] } }`. Request validation errors return HTTP 400 with field details.

Authentication uses an HTTP-only `mrfixit_session` cookie. The API also accepts a `Bearer` token. Protected requests re-check the account against PostgreSQL, so suspended or deleted accounts cannot continue using an old token. Role and ownership checks are enforced on the API.

## Public and authentication endpoints

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | Public | API and database health |
| GET | `/categories` | Public | Active categories and subcategories |
| GET | `/categories/:categoryId/subcategories` | Public | Active services for a category |
| GET | `/categories/admin/all` | Admin | Full category catalog, including inactive records |
| GET | `/technicians/search` | Public | Paginated local service discovery |
| GET | `/technicians/:technicianId` | Public | Approved technician profile |
| GET | `/technicians/:technicianId/reviews` | Public | Paginated approved reviews |
| POST | `/technicians/:technicianId/reports` | Customer | Report a listing |
| POST | `/auth/register` | Public | Create customer account |
| POST | `/auth/register/technician` | Public | Create technician account and pending profile |
| POST | `/auth/login` | Public | Sign in |
| POST | `/auth/logout` | Public | Clear session cookie |
| GET | `/auth/me` | Signed in | Current account and technician profile summary |

Search query parameters: `categoryId`, `subcategoryId`, `lat`, `lng`, `locality`, `city`, `radiusKm` (1–100, default 25), `minRating` (0–5), `availability` (`any` or `scheduled`), `sort` (`distance`, `rating`, `experience`), `page` (default 1), and `pageSize` (1–50, default 12). Coordinates must be supplied as a pair; otherwise provide a locality or city. Search results contain approximate provider locations, not customer addresses.

## Customer endpoints

All paths are relative to `/customers`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/me` | Current account profile |
| PATCH | `/me` | Update name and/or phone |
| GET | `/me/addresses` | List private service addresses |
| POST | `/me/addresses` | Create address |
| PATCH | `/me/addresses/:addressId` | Update owned address |
| DELETE | `/me/addresses/:addressId` | Delete owned address |

## Technician endpoints

All paths are relative to `/technicians`; these require a technician account.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/me/profile` | Technician profile, verification status/history, services, areas and availability |
| PATCH | `/me/profile` | Update profile and contact details |
| PUT | `/me/services` | Replace listed subcategories and optional prices |
| GET | `/me/areas` | List service areas |
| POST | `/me/areas` | Add locality and optional coordinates/radius |
| DELETE | `/me/areas/:areaId` | Remove owned service area |
| GET | `/me/availability` | Read recurring availability |
| PUT | `/me/availability` | Replace recurring weekly availability (UTC) |

## Booking endpoints

All paths are relative to `/bookings`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/` | Customer | Request a booking from a chosen approved technician |
| GET | `/me` | Customer or technician | Paginated owned bookings |
| GET | `/:bookingId` | Booking owner | Booking details and status timeline |
| PATCH | `/:bookingId/cancel` | Booking owner | Cancel when the current state permits it |
| PATCH | `/:bookingId/status` | Assigned technician | Accept, reject, travel or start repair |
| POST | `/:bookingId/quotation` | Assigned technician | Create/update an estimate |
| PATCH | `/:bookingId/quotation/decision` | Booking customer | Approve or reject the current estimate revision |
| POST | `/:bookingId/final-charges` | Assigned technician | Record final charges and complete in-progress repair |
| POST | `/:bookingId/review` | Customer on completed booking | Submit the booking's unique review |

Money fields are non-negative decimal amounts in the request and are stored as PostgreSQL `DECIMAL`. Quotation fields: `inspectionAmount`, `labourAmount`, `partsAmount`, `otherAmount`, optional `otherDescription`, `notes` and `validUntil`. Each technician submission creates a new immutable estimate revision. The current quotation exposes `currentRevision` and `revisions`; each revision records its submitted actor, amounts, `decisionStatus` (`PENDING`, `APPROVED`, or `REJECTED`), decision timestamp, customer response, and decision actor. Customer decisions use `decision` (`APPROVED` or `REJECTED`) and optional `response`.

The technician cannot move an accepted booking to `ON_THE_WAY` or `IN_PROGRESS`, and cannot complete an in-progress booking, until the current estimate revision is approved. Updating an estimate creates a new pending revision; prior amounts and decisions remain recorded.

Final-charge fields: `labourAmount`, `partsAmount`, `otherAmount`, optional `otherDescription`, `paymentMethod`, and `markedPaid`. A payment record is informational only; payment is made directly to the technician.

## Admin endpoints

All paths are relative to `/admin`; these require an active admin account.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/dashboard` | Database-backed counts, booking statuses and recent bookings |
| GET | `/technicians/pending` | Paginated pending listings |
| PATCH | `/technicians/:technicianId/review` | Approve or reject a listing |
| GET | `/users` | Paginated/searchable users |
| PATCH | `/users/:userId/status` | Suspend/reactivate an account |
| GET | `/bookings` | Paginated platform bookings |
| GET | `/categories` | Full service catalog |
| POST | `/categories` | Create category |
| PATCH | `/categories/:categoryId` | Update category |
| POST | `/categories/:categoryId/subcategories` | Create subcategory |
| PATCH | `/subcategories/:subcategoryId` | Update/disable subcategory |
| GET | `/reviews` | Paginated reviews |
| PATCH | `/reviews/:reviewId` | Approve/hide review |
| GET | `/reports` | Paginated content reports |
| PATCH | `/reports/:reportId` | Update report status |

List endpoints accept `page` and `pageSize` (maximum 100 for admin lists; other endpoint limits are validated individually). No endpoint returns password hashes.

## Technician verification

The existing `listingStatus` database field is the verification state (`PENDING`, `APPROVED`, or `REJECTED`). API summaries expose `verificationStatus` as a clear alias. Verification means administrator review of the submitted technician profile, selected services, and service coverage. It does not claim identity, licensing, insurance, criminal-history, or background verification, and no identity documents are collected.

Technician profile, service, or coverage changes return the profile to `PENDING` and record a new submission timestamp. Administrator decisions are stored in `technician_verification_reviews` with the reviewer, status, note, and timestamp. Only approved, active technicians are public or can receive bookings. `/technicians/me/profile` is restricted to the technician account; `/admin/technicians/pending` and review actions are restricted to administrators.
