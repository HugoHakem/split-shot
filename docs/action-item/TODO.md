# CoffeeCounter TODO

> Status: Completed. This TODO should be considered addressed by the following local, unpushed commits:
>
> - `3d9aa4c` chore: finish todo hardening
> - `d56b1fc` chore: update vscode config linting
> - `79ae4ad` fix(corrections): use rpc for bean deactivation
> - `05986aa` test: add balance tests and check scripts
> - `d801c96` fix(reports): align calendar month reporting
> - `81bce42` feat(corrections): add financial correction workflows
> - `4033d6c` fix(api): harden group and financial mutations
> - `01f53f7` feat(db): add security and correction safeguards

This plan is based on the deep review of the Astro/Supabase app. The app builds, but it is not ready to ship until the P0/P1 items are fixed and verified.

## P0: Ship Blockers

### 1. Lock down group membership and invite access

Problem:

- Any authenticated user can currently read all rows in `groups`, including invite tokens.
- Any authenticated user can insert themselves into any group if they know or discover the group id.
- The insert policy does not prevent users from assigning themselves the `owner` role.
- The database does not enforce the intended "one group per user" rule.

Plan:

- Replace broad `groups_select_auth` with a narrower policy that only exposes groups the current user belongs to.
- Move invite lookup/joining into a controlled database function or trusted server route that validates an invite token without exposing all tokens.
- Change `group_members` insert rules so normal users can only join through the controlled invite path and can only become `member`.
- Add a database constraint or unique index on `group_members(user_id)` if each user must belong to exactly one group.
- Add migration checks for existing users with multiple groups before enforcing the uniqueness constraint.

Validation:

- A user cannot list unrelated groups or invite tokens.
- A user cannot join a group by posting an arbitrary `group_id`.
- A user cannot self-insert as `owner`.
- A user cannot be inserted into two groups.

### 2. Fix owner leave, kick, and ownership transfer under RLS

Problem:

- Production RLS only allows a member to delete their own `group_members` row.
- Owner kick, owner transfer, and last-member group deletion are attempted by API routes but are not supported by RLS.
- The API ignores several mutation errors and can return success even when nothing changed.

Plan:

- Decide whether group administration should be done through security-definer database functions or through a service-role server client with strict server-side checks.
- Implement one authoritative path for:
  - owner removes member
  - owner transfers ownership
  - owner leaves after transfer
  - last member deletes group
- Check and return every Supabase mutation error in `src/pages/api/groups/leave.ts` and `src/pages/api/groups/kick.ts`.
- Ensure group deletion only happens when the requester is the final member.

Validation:

- Owner can transfer ownership and leave in production mode.
- Owner can remove a debt-free member in production mode.
- Non-owner cannot remove another member.
- API returns an error when the database mutation fails.
- Last-member leave actually deletes the group.

### 3. Validate settlement receivers and harden balance math

Problem:

- `/api/settle/log` accepts any `receiver_id`, even if that profile is not a member of the current group.
- A crafted settlement can distort group balances or hide debt by paying a non-member.
- Balance calculation rounds per user share independently, which can create one-cent residuals that cannot be settled because the UI ignores balances at or below one cent.

Plan:

- In `/api/settle/log`, verify `receiver_id` belongs to `locals.group.id` before inserting.
- Add a database-level guard, preferably a trigger or security-definer insert function, to reject settlements unless payer and receiver are both current group members.
- Centralize settlement/balance calculation into one shared server module or database function used by `settle.astro`, `leave.ts`, and `kick.ts`.
- Replace naive per-user `Math.round(cups * costPerCup)` with deterministic cent allocation:
  - floor each user's share
  - distribute remaining cents by largest fractional remainder
  - guarantee allocated shares sum exactly to `price_cents`
- Make the settle UI and leave/kick debt checks use the same threshold.

Validation:

- Posting a settlement to a non-member returns 400 or 403.
- Total calculated debt always sums to zero.
- One-cent leftovers are either shown and settleable or treated consistently as zero.
- Leave/kick checks match the settle page display.

### 4. Validate coffee log bean ids server-side

Problem:

- `/api/coffee/log` inserts any supplied `bean_bag_id`.
- A stale or crafted request can log against a finished bag and change finished-bag settlement totals after the bag has been closed.

Plan:

- If `bean_bag_id` is present, query `bean_bags` for the current group and `is_active = true`.
- Reject missing, inactive, or cross-group bean ids before inserting the log.
- Decide whether logging without a bag should remain allowed. If allowed, keep `bean_bag_id = null`; if not, reject when active bags exist but no bean was selected.

Validation:

- Logging against an active in-group bag succeeds.
- Logging against a finished bag fails.
- Logging against another group's bag fails.
- Logging with `null` behaves according to the product decision.

## P1: Security And Abuse Hardening

### 5. Fail closed if dev bypass is enabled outside local development

Problem:

- `DEV_BYPASS_AUTH=true` creates mock sessions and uses a service-role Supabase client.
- This is useful locally but catastrophic if deployed.

Plan:

- Add a startup/runtime guard that throws if `DEV_BYPASS_AUTH=true` and the environment is not local development.
- Keep `SUPABASE_SERVICE_ROLE_KEY` out of Netlify production env unless there is a specific, audited server-only use.
- Add a deployment checklist item to confirm dev bypass is false.

Validation:

- Production build/runtime fails loudly if dev bypass is enabled.
- Local dev bypass still works when explicitly enabled.

### 6. Restrict auth callback redirects

Problem:

- `/auth/callback` redirects to the raw `next` query parameter.

Plan:

- Only allow relative paths that start with `/` and do not start with `//`.
- Optionally maintain an allowlist of known app paths.
- Default to `/` for invalid values.

Validation:

- `next=/join/<token>` still works.
- `next=https://example.com` redirects to `/`.
- `next=//example.com` redirects to `/`.

### 7. Reduce profile data exposure

Problem:

- `profiles_select_all` allows all authenticated users to read all profiles.

Plan:

- Replace global profile read access with group-scoped profile access through `group_members`.
- Keep direct self-profile read/update for the current user.
- Update queries that need group members to fetch profiles through membership joins.

Validation:

- A user can see profiles for members of their group.
- A user cannot enumerate profiles outside their group.
- Existing leaderboard, profile, settle, and activity views still render member names.

### 8. Add CSRF protection for state-changing routes

Problem:

- State-changing API routes rely on cookie auth and do not check origin or a CSRF token.

Plan:

- Add an origin check for same-site POST requests.
- Consider adding a CSRF token for form and JSON POSTs.
- Apply this consistently to API routes and server-rendered POST handlers.

Validation:

- Same-origin app actions still work.
- Cross-origin form/POST attempts are rejected.

## P2: Product Completeness

### 9. Add correction workflows for financial inputs

Problem:

- Coffee logs, bean entries, bag finish state, and settlement records affect money but cannot be corrected in the app.

Plan:

- Add "undo last coffee" for the current user.
- Add owner/admin controls to edit or deactivate mistaken bean bags before settlement.
- Add settlement reversal instead of destructive delete, preserving audit history.
- Consider an activity/audit log for financial changes.

Validation:

- A user can correct a mistaken tap without database access.
- A mistaken settlement can be reversed and balances recalculate correctly.
- Finished bag costs remain auditable.

### 10. Make reporting periods consistent

Problem:

- Leaderboard uses rolling 7/30-day periods.
- Profile uses calendar month and rolling 7-day periods.

Plan:

- Choose one definition for "week" and "month".
- Apply it consistently across profile and leaderboard.
- Label rolling periods explicitly if that is the intended behavior.

Validation:

- Counts match between profile and leaderboard for the same user and period.

### 11. Improve input validation and limits

Problem:

- Several text and numeric fields rely mostly on client-side validation or database constraints.

Plan:

- Add server-side limits for bean name, roaster, origin, notes, group name, and settlement notes.
- Reject non-finite numbers, excessively large prices/weights, and unexpected types.
- Return user-friendly API errors instead of raw database error messages.

Validation:

- Oversized or malformed payloads are rejected with 400.
- Normal app forms still work.

## P3: Engineering Readiness

### 12. Add test and type-check scripts

Problem:

- `pnpm build` passes.
- `astro check` is not configured because `@astrojs/check` and `typescript` are missing.
- There are no automated tests for auth, groups, settlements, or logging.

Plan:

- Add `typescript` and `@astrojs/check`.
- Add scripts:
  - `pnpm check`
  - `pnpm test`
  - optionally `pnpm lint`
- Add integration tests for:
  - invite join
  - one-group-per-user enforcement
  - owner transfer and kick
  - coffee logging validation
  - settlement receiver validation
  - deterministic balance calculation

Validation:

- `pnpm build` passes.
- `pnpm check` passes.
- Tests cover the P0 flows before shipping.

### 13. Consolidate balance calculation

Problem:

- Settlement math is duplicated between the settle page and group leave/kick API route.

Plan:

- Extract balance logic into a shared server module or database function.
- Use it from:
  - `src/pages/settle.astro`
  - `src/pages/api/groups/leave.ts`
  - `src/pages/api/groups/kick.ts`
- Add unit tests around known examples.

Validation:

- All callers return identical balances for the same fixture.
- Rounding behavior is covered by tests.

## Suggested Fix Order

1. Fix RLS and membership constraints.
2. Fix owner admin flows and API error handling.
3. Fix settlement receiver validation and deterministic balance math.
4. Fix coffee log bean validation.
5. Add production guard for dev bypass.
6. Add safe auth redirects and profile visibility tightening.
7. Add tests/check scripts around the fixed flows.
8. Add correction workflows before real users rely on the app for money.

## Current Verification Baseline

- `pnpm build` passes.
- `pnpm exec astro check` is not currently usable without installing `@astrojs/check` and `typescript`.
- No automated tests are configured.
