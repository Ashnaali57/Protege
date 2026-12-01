# PROTÉGÉ REST API Documentation

Base URL: `http://localhost:4000/api`  
Authentication: `Authorization: Bearer <JWT_TOKEN>`

---

## Health
- `GET /api/health` — Returns service status and timestamp.

## Auth & Profiles (`/api/auth`)
- `POST /api/auth/register` — Register `STUDENT` or `LANDLORD` account (`ADMIN` cannot self-register). Returns `{ token, user }`.
- `POST /api/auth/login` — Authenticate with `{ email, password }`. Returns `{ token, user }`.
- `GET /api/auth/me` *(Auth)* — Fetch authenticated user with `studentProfile` or `landlordProfile`.
- `PUT /api/auth/profile` *(Auth)* — Update user & role-specific profile fields.

## PG Listings & Rooms (`/api/pgs`)
- `GET /api/pgs` — Search/filter/sort PG listings (`search`, `area`, `gender`, `maxRent`, `minSafetyScore`, `verifiedOnly`, `ecoBadgeOnly`, `sortBy`, `ids`).
- `GET /api/pgs/mine/list` *(Landlord/Admin)* — List landlord's own PGs with documents and counts.
- `GET /api/pgs/:id` — Full PG detail: rooms, safety documents, score breakdown, verified reviews, utility records, hygiene poll stats, verification history.
- `POST /api/pgs` *(Landlord/Admin)* — Create PG listing (always starts `UNVERIFIED`, score `0`).
- `PUT /api/pgs/:id` *(Owner Landlord/Admin)* — Update PG details.
- `POST /api/pgs/:id/rooms` *(Owner Landlord/Admin)* — Add room configuration to a PG.

## Safety Document Verification & AI Pre-Check (`/api/documents`)
- `GET /api/documents/pg/:pgId` *(Auth)* — List all safety documents & verification history for a PG.
- `POST /api/documents/upload` *(Landlord/Admin, multipart `file`)* — Upload Fire NOC, Structural Stability, Building Plan, Electricity, or Water document; automatically runs `runAiDocumentPrecheck()` and stores `aiFlagged`, `aiRiskLevel`, `aiFlagsJson`, `aiSummary`.
- `GET /api/documents/:id/download` *(Auth)* — Authorized file download.
- `POST /api/documents/:id/verify` *(Admin only)* — Human verifier decision (`UNDER_REVIEW` | `VERIFIED` | `REJECTED` | `RESUBMISSION_REQUIRED`) with mandatory `notes`; recalculates PG Safety Compliance Score and logs `VerificationRecord` + `AuditLog`.

## Fairness — 3-Party Deposit Protection (`/api/deposits`)
- `GET /api/deposits` *(Auth)* — List deposit records scoped to current user's role.
- `POST /api/deposits/agreements` *(Auth)* — Create a `RentalAgreement` + `Deposit` tracking record with 3 pending `DepositApproval` parties (`STUDENT`, `LANDLORD`, `UNION_REP`) and initial `DepositTransaction`.
- `POST /api/deposits/:id/request-release` *(Student/Landlord/Admin)* — Initiate move-out deposit release with optional `requestedDeductionAmount`.
- `POST /api/deposits/:id/approve` *(Authorized Party)* — Record `APPROVED` or `REJECTED` sign-off for `STUDENT`, `LANDLORD`, or `UNION_REP` (Admin). Deposit transitions to `RELEASED` only when all 3 parties have approved.

## Voice — Verified Reviews (`/api/reviews`)
- `GET /api/reviews/pg/:pgId` — List visible, stay-verified reviews for a PG.
- `POST /api/reviews` *(Student only, optional multipart `leaseProof`)* — Submit review verified by `INSTITUTIONAL_EMAIL` (`.edu`/`.ac.in`/`.edu.in`) or `PAST_LEASE` (active agreement or uploaded proof). Blocks duplicate reviews per student per PG (`409 Conflict`).
- `POST /api/reviews/:id/report` *(Auth)* — Flag inappropriate review for admin moderation.
- `POST /api/reviews/:id/moderate` *(Admin only)* — Approve stay proof or hide/remove flagged review.

## Complaints (`/api/complaints`)
- `GET /api/complaints` *(Auth)* — Role-scoped complaints list.
- `POST /api/complaints` *(Auth, optional multipart `evidence`)* — Report safety hazard, illegal basement work, deposit dispute, or hygiene issue.
- `POST /api/complaints/:id/respond` *(Owner Landlord/Admin)* — Landlord response & status update.
- `POST /api/complaints/:id/admin-action` *(Admin only)* — Escalate (e.g., to MCD/DFS/Proctor) or resolve complaint.

## Care — Emergency SOS & Offline Contacts (`/api/emergency`)
- `GET /api/emergency` *(Auth)* — Returns Delhi emergency lines (`112`, `102`, `101`, `1091`), user's saved contacts, and alert history.
- `POST /api/emergency/contacts` *(Auth)* — Add trusted emergency contact.
- `DELETE /api/emergency/contacts/:id` *(Auth)* — Remove user's contact.
- `POST /api/emergency/sos` *(Auth)* — Dispatch SOS alert with optional GPS coordinates; returns `confirmed: true` and `DELIVERED_TO_SERVER` only upon server persistence.
- `POST /api/emergency/sos/:id/acknowledge` *(Admin only)* — Acknowledge or resolve SOS alert.

## Eco-Health — Sustainability & Hygiene (`/api/eco`)
- `GET /api/eco/pg/:pgId` — Get utility bills, walkthrough videos, weekly hygiene poll summary, and Eco-Health score.
- `POST /api/eco/utilities` *(Landlord/Admin, multipart `file`)* — Submit DJB water bill, BSES/TPDDL electricity bill, or eco walkthrough video.
- `POST /api/eco/utilities/:id/verify` *(Admin only)* — Verify or reject utility record and recalculate `ecoScore`.
- `POST /api/eco/polls` *(Student only)* — Vote once per ISO week (`YYYY-Www`) per PG in the student hygiene poll.

## Admin & Notifications (`/api/admin`, `/api/notifications`)
- `GET /api/admin/dashboard` *(Admin only)* — Real-time DB counts and queues (pending/flagged docs, active complaints, 3-party deposits, SOS alerts, pending utilities, flagged reviews).
- `GET /api/admin/audit-logs` *(Admin only)* — Searchable immutable audit trail.
- `GET /api/notifications` *(Auth)* — List user notifications + unread count.
- `POST /api/notifications/:id/read` *(Auth)* — Mark one read.
- `POST /api/notifications/read-all` *(Auth)* — Mark all read.
