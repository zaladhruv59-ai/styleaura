# Firestore Security Specification

## 1. Data Invariants
1. Only verified admins (`/admins/{uid}` or verified runtime bootstrap admin `zaladhruv59@gmail.com`) may create, update, or delete catalog resources (`products`, `categories`, `collections`, `banners`, `website_settings`).
2. Customers cannot self-assign `role: 'admin'` or clear `isBlocked` on their own `/profiles/{uid}` document.
3. User PII (`profiles/{uid}`) is strictly readable only by the document owner or an admin (`allow list` is restricted to admin only).
4. Subcollection items under `/wishlists/{uid}/items/{productId}` and `/carts/{uid}/items/{itemId}` are strictly accessible only to the owning authenticated user (`request.auth.uid == uid`).
5. Draft products (`status == 'draft'`), hidden categories (`isVisible == false`), and inactive banners (`isActive == false`) are never readable by non-admin users.
6. Every document write validates strict key allowlists (`hasAll` + `hasOnly`), string `.size()` bounds, `isValidId()` path validation, and server `request.time` timestamps (`createdAt`, `updatedAt`).

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated write to `/products/p1` -> `PERMISSION_DENIED`
2. Non-admin customer creating `/products/p1` -> `PERMISSION_DENIED`
3. Customer registering `/profiles/{uid}` with `role: 'admin'` -> `PERMISSION_DENIED`
4. Customer updating `/profiles/{uid}` to set `isBlocked: false` or `role: 'admin'` -> `PERMISSION_DENIED`
5. Customer reading another user's `/profiles/{otherUid}` -> `PERMISSION_DENIED`
6. Customer listing `/profiles` collection -> `PERMISSION_DENIED`
7. Customer reading a `draft` product via `get` or `list` -> `PERMISSION_DENIED`
8. Unverified email spoof trying to claim admin access -> `PERMISSION_DENIED`
9. Shadow field injection (`extraAdminFlag: true`) on `/wishlists/{uid}/items/{id}` -> `PERMISSION_DENIED`
10. Oversized 10KB string injected into `productId` or `comment` -> `PERMISSION_DENIED`
11. Forged client `createdAt` timestamp not equal to `request.time` -> `PERMISSION_DENIED`
12. Customer reading `/admin_activity_logs` or `/affiliate_clicks` -> `PERMISSION_DENIED`
13. Visitor reading or listing `/grievance_reports` or `/ip_reports` (PII isolation) -> `PERMISSION_DENIED`
14. Visitor submitting `/grievance_reports` or `/ip_reports` with pre-set `status: 'resolved'` or injected `adminResponseNote` -> `PERMISSION_DENIED`
15. Non-admin reading draft `/legal_pages` or modifying `/affiliate_partners` or `/legal_settings` -> `PERMISSION_DENIED`

