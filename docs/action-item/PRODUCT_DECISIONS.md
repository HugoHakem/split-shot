# CoffeeCounter Product Decisions

> Status: Current deferred-decision log. This document can be considered complete for the current product pass; it records the items intentionally left out of the implementation scope.
>
> Related local, unpushed commits:
>
> - `b74e42a` fix(beans): guard reopening and departures
> - `5cf0fbd` feat(audit): add group activity trail
> - `e5fa401` fix(coffee): limit undo to today's logs
> - `81bce42` feat(corrections): add financial correction workflows

## Settlement Confirmation

Status: deferred

Decision:

- Do not add settlement confirmation for now.
- Keep the current flow where a user records a settlement and mistakes are handled through settlement reversal.

Rationale:

- CoffeeCounter is currently scoped for a small trusted group.
- Confirmation would add extra states, UI, and edge cases without solving an active problem.
- Settlement history plus reversal gives enough correction and accountability for the current use case.

Revisit if:

- Users start disputing recorded settlements.
- The group wants balances to change only after the receiver confirms payment.
- Pending or claimed payments become a meaningful source of confusion.

## Manual Coffee Timestamp

Status: deferred

Decision:

- Do not let users backdate or manually choose coffee log timestamps for now.
- Keep coffee logging tied to the current time.

Rationale:

- The current product is optimized for quick, low-friction logging.
- Manual timestamps would add validation, time zone handling, and more opportunities for accidental edits.
- Same-day undo already covers the most likely correction path.

Revisit if:

- Users regularly forget to log coffee until a later day.
- Reports need precise historical entry corrections.
- The audit trail shows repeated undo/relog behavior that timestamp edits would simplify.

## Multiple Cups Per Log

Status: deferred

Decision:

- Do not add a multi-cup coffee logging flow for now.
- Keep each coffee action as one cup, with same-day undo removing only the latest cup.

Rationale:

- Single-cup logs keep balances and undo behavior easy to understand.
- Bulk logging would need clearer rules for partial undo, cup attribution, and accidental over-entry.
- Offering coffee to others is better represented by each person logging their own cup until there is a recurring need.

Revisit if:

- Users frequently log several cups in a row.
- One person regularly records coffee on behalf of others.
- The audit trail shows repeated same-minute logs that point to a real bulk-entry workflow.

## Per-Bag Settlement Allocation

Status: deferred

Decision:

- Do not track which settlements pay for which specific bean bags for now.
- Keep settlements as group-level balance corrections.

Rationale:

- Current safeguards already protect the main integrity risks around leaving, removal, and reopening bags.
- A single settlement can cover several bags or only part of a balance, so per-bag allocation would need extra rules and UI.
- The added complexity is not needed while the product only needs simple group settlement history and reversals.

Revisit if:

- Users need to know exactly which bags a payment settled.
- Reopening rules need to distinguish settled and unsettled bags with per-bag precision.
- Partial settlements across multiple bags become confusing in practice.
