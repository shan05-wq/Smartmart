# Security Specification — SmartMart Multi-Tenant Platform

## 1. Data Invariants
1. **Multi-Tenant Isolation**: Every business-scoped document contains `businessId`. Cross-tenant reads and writes are strictly denied. Membership is verified against `/memberships/{businessId}_{uid}` with `isActive == true`.
2. **Identity & Privilege Integrity**: Users cannot elevate their own role or write to `/memberships` unless they are the verified business owner or super admin (`haidernaqviai05@gmail.com` with `email_verified == true`).
3. **PII Isolation**: Customer phone numbers, delivery addresses, and Khata balances live in `/customers` and `/orders`, readable only by authorized active staff of that `businessId`. Public order tracking uses `/orderTracking/{orderNumber}` containing only non-PII status fields (`get` only, `list` blocked for public).
4. **Wholesale Cost Isolation**: `purchaseCost` and `supplierId` live in `/productCosts`, isolated from the public `/products` storefront catalog.
5. **Temporal & Financial Integrity**: All `createdAt`/`updatedAt` timestamps must match `request.time`. Sales enforce `discountAmount <= subtotal` and payment + credit split reconciliation (`paidCash + paidBank + paidWallet + creditAmount == totalAmount`). Supplier purchases enforce `paidAmount <= totalAmount`. Daily cash closings verify `expectedClosingCash == openingCash + totalCashIn - totalCashOut` and `difference == actualCountedCash - expectedClosingCash`. Sales only transition `completed -> reversed` by `owner`/`manager`, cancelled orders are locked, and ledgers/stock movements/audit logs are append-only.
6. **Atomic Sync**: Guest/customer order creation enforces simultaneous creation of `/orderTracking/{orderNumber}` via `existsAfter()`. Business creation enforces simultaneous owner membership creation via `existsAfter()`.

## 2. Dirty Dozen Adversarial Payloads
1. **Cross-Tenant Product Hijack**: Staff of `biz_alpha` tries to `create` or `update` a product with `businessId: "biz_beta"`. -> `PERMISSION_DENIED`
2. **Self-Assigned Owner Escalation**: Signed-in non-member tries to write `/memberships/biz_smartmart_lahore_<uid>` with `role: "owner"`. -> `PERMISSION_DENIED`
3. **Unverified Email Spoof**: User with `email: "haidernaqviai05@gmail.com"` and `email_verified: false` tries to read `/customers`. -> `PERMISSION_DENIED`
4. **Shadow Field Injection**: Member attempts to inject `"isAdmin": true` or `"ghostField": 123` on `/products/{id}`. -> `PERMISSION_DENIED`
5. **PII Scraping List Query**: Unauthenticated user runs `list` on `/orders` or `/customers`. -> `PERMISSION_DENIED`
6. **Order Tracking Enumeration**: Public user runs `list` on `/orderTracking`. -> `PERMISSION_DENIED`
7. **Orphaned Order Attack**: Guest submits an order with non-existent `businessId: "biz_fake"` or skips `/orderTracking/{orderNumber}`. -> `PERMISSION_DENIED`
8. **Fake Paid Order Tampering**: Guest submits `/orders` with `status: "delivered"` and `paymentStatus: "paid"`. -> `PERMISSION_DENIED`
9. **ID Poisoning / Resource Exhaustion**: Attacker writes `/products/<1000-char-id>` or injects a 5000-char `name`. -> `PERMISSION_DENIED`
10. **Stock Ledger Erasure**: Inventory staff attempts `delete` on `/stockMovements/{id}` or `/auditLogs/{id}`. -> `PERMISSION_DENIED`
11. **Timestamp Forgery**: Authenticated staff submits `createdAt` set to a past client date instead of `request.time`. -> `PERMISSION_DENIED`
12. **Cashier Settings Overreach & Closing Tampering**: Staff with `role: "cashier"` tries to modify `/businesses/{businessId}`, reverse `/sales/{saleId}`, or submit mismatched `dailyClosings` cash math. -> `PERMISSION_DENIED`
