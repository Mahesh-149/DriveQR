# DriveQR Firestore Security Specification

## 1. Data Invariants
1. Every document in `/merchants`, `/transactions`, and `/payments` belongs exclusively to an authenticated user with a verified email (`request.auth.token.email_verified == true`) and `ownerId == request.auth.uid`.
2. Every document ID must satisfy `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars). Transaction and payment IDs must additionally match `^DQR-[0-9]{13}-[A-Z0-9]{6}$` and equal `data.txnRef`.
3. Every `upiId` must match NPCI VPA format `^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$` with length 5..120.
4. Transaction amounts must be strictly numeric (`int` or `float`), `> 0`, and `<= 100000`, with currency fixed to `"INR"`.
5. Timestamps (`createdAt`, `updatedAt`, `paidAt`) must strictly equal `request.time` on creation/transition and `createdAt` is immutable.
6. Transaction lifecycle is strictly one-way: `GENERATED -> PAID` (atomic batch creating `/payments/{txnRef}`) or `GENERATED -> EXPIRED`. Once `PAID` or `EXPIRED`, the transaction is terminally locked and cannot be updated or deleted.
7. `/payments/{txnRef}` is append-only (`update` and `delete` denied), requires an existing `GENERATED` parent transaction owned by `request.auth.uid`, and enforces `getAfter` atomic transition of `/transactions/{txnRef}` to `PAID` with matching `amount` and `upiId`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Create `/transactions/DQR-1700000000000-ABC123` without auth -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Create `/merchants/m1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing**: User A creates `/transactions/...` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: Create `/merchants/m1` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Invalid UPI ID Format**: Create `/transactions/...` with `upiId: "not-a-upi-id"` -> `PERMISSION_DENIED`.
6. **Negative / Overflow Amount**: Create `/transactions/...` with `amount: -50` or `amount: 500000` -> `PERMISSION_DENIED`.
7. **Client-Forged Timestamp**: Create `/transactions/...` with `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
8. **State Shortcutting on Create**: Create `/transactions/...` directly with `status: "PAID"` -> `PERMISSION_DENIED`.
9. **Non-Atomic Payment Settlement**: Update `/transactions/{txnRef}` to `status: "PAID"` without atomically creating `/payments/{txnRef}` -> `PERMISSION_DENIED`.
10. **Terminal State Tampering**: Update an already `PAID` or `EXPIRED` transaction back to `GENERATED` or alter its `amount` -> `PERMISSION_DENIED`.
11. **Orphaned Payment Forgery**: Create `/payments/DQR-9999999999999-FAKE01` without a matching `GENERATED` transaction -> `PERMISSION_DENIED`.
12. **Cross-Owner List / Read Scraping**: User B attempts `get` or unscoped `list` on User A's `/merchants`, `/transactions`, or `/payments` -> `PERMISSION_DENIED`.
