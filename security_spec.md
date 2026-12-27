# Security Specification — bet jer UG

## Data Invariants
1. A player can ONLY read, create, and update their own `/users/{userId}` document and subcollections (`payment_methods`, `bets`, `transactions`).
2. Only the verified owner (`request.auth.token.email == 'kiddjerome54@gmail.com' && request.auth.token.email_verified == true`) can read/list across all users, read `/house_settlements`, read/write `/private_config`, update `/public_config`, override bets, adjust wallets, freeze accounts, and write `/admin_audit_logs`.
3. A player can NEVER read `/private_config`, `/house_settlements`, `/admin_audit_logs`, or another player's profile/history.
4. No raw credit card PAN or CVV fields are permitted in `payment_methods` (`last4` is strictly `<= 4` chars).
5. Players cannot unfreeze their own account (`frozen` field is owner-immutable during player updates).
6. Settled bet tickets (`won`, `lost`, `cashed_out`, `voided`) are terminally locked for players; only the verified owner can adjust/void them.
7. `admin_audit_logs` are immutable (no update or delete even by owner).
8. `house_settlements` never store the owner's private payout destination inside player-created documents.

## Dirty Dozen Attack Scenarios
1. Unauthenticated read of `/users/u1` -> DENIED
2. Player A reading Player B's `/users/u2/bets` -> DENIED
3. Player A reading `/private_config/settlement` (owner payout destination) -> DENIED
4. Player A listing `/house_settlements` -> DENIED
5. Player A spoofing `owner` email with `email_verified: false` -> DENIED
6. Player A setting `frozen: false` on their own frozen account -> DENIED
7. Player A injecting a shadow field (`isAdmin: true`) in `/users/u1` -> DENIED
8. Player A saving a 16-digit PAN in `payment_methods.last4` -> DENIED
9. Player A deleting a settled bet or altering a won payout -> DENIED
10. Player A modifying `/public_config/platform` -> DENIED
11. Player A creating a `house_settlement` attributed to another `userId` -> DENIED
12. Anyone updating/deleting an entry in `/admin_audit_logs` -> DENIED
