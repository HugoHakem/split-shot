# CoffeeCounter Product TODO

> Status: Completed for the current product scope. This TODO can be considered addressed, with settlement confirmation, manual coffee timestamps, multiple-cup logging, and per-bag settlement allocation explicitly deferred in `PRODUCT_DECISIONS.md`.
>
> Addressed by the following local, unpushed commits:
>
> - `b74e42a` fix(beans): guard reopening and departures
> - `5cf0fbd` feat(audit): add group activity trail
> - `e5fa401` fix(coffee): limit undo to today's logs
> - `6dab2ed` feat(settings): add profile and group controls
> - `fbc4455` feat(settle): explain balances by bag
> - `8771d06` feat(beans): reopen finished bean bags
> - `81bce42` feat(corrections): add financial correction workflows
> - `79ae4ad` fix(corrections): use rpc for bean deactivation

This TODO is scoped for a small trusted group using the app daily. It assumes free Supabase hosting, modest usage, and no need for payment integrations, exports, or notifications.

Out of scope for now:

- Payment links, bank details, receipts, or payment provider integrations.
- Data export and migration tooling.
- Notifications, reminders, or automated nudges.
- Scaling work for a large public user base.

## P0: Must Have Before Real Use

### 1. Undo or correct coffee logs

Problem:

- A user can accidentally tap the coffee button.
- There is no way to undo a mistaken cup.
- Mistakes affect rankings, bean consumption, and settlement balances.

Plan:

- Add an "undo last coffee" action for the current user.
- Only allow undo for the user's own recent log.
- Decide a reasonable undo window, for example same day or last 10 minutes.
- Show a clear success/error toast after undo.
- Recalculate today's count and activity feed after undo.

Validation:

- A user can undo their own latest coffee.
- A user cannot undo another member's coffee.
- Undo updates home, rankings, bean cup counts, and settlement balances.
- Undoing a coffee from a finished bag behaves consistently with the chosen rules.

### 2. Edit and correct bean bag details

Problem:

- Bean name, roaster, origin, weight, price, and notes can be entered incorrectly.
- Price and weight directly affect settlement calculations.
- There is no correction path after adding a bag.

Plan:

- Add an edit action on bean bags.
- Allow editing name, roaster, origin, notes, weight, and price.
- Consider restricting price/weight edits after the bag is finished, or show a warning because balances will change.
- Keep server-side validation for all edited fields.
- Record `updated_at` on bean bags if useful for audit/display.

Validation:

- A member can correct a typo in bean details.
- Correcting price/weight changes cost-per-cup and settlement balances.
- Invalid values are rejected server-side.

### 3. Reopen or unfinish a bean bag

Problem:

- A bag can be marked finished too early.
- Finished bags stop accepting votes and are included in settlement calculations.
- There is no way to reopen a bag if the group made a mistake.

Plan:

- Add a "Reopen bag" action for finished bags.
- Require a confirmation because reopening changes settlement state.
- Consider allowing any member in the trusted group to reopen, or limit it to the member who registered the bag.
- Make logging only possible for active bags after the coffee-log validation work is complete.

Validation:

- A finished bag can be reopened intentionally.
- Reopened bags leave the settlement calculation until finished again.
- The home bean picker includes reopened active bags.

## P1: Shared Money Clarity

### 4. Add settlement reversal

Problem:

- A settlement can be recorded with the wrong amount or receiver.
- Deleting financial history is not ideal, even for a trusted group.

Plan:

- Add a reversal action for settlement history rows.
- Prefer inserting a reversing settlement record over deleting the original row.
- Label reversed/reversal rows clearly in the history.
- Prevent duplicate reversals of the same settlement.

Validation:

- A mistaken settlement can be reversed from the UI.
- Balances return to the previous state after reversal.
- Settlement history remains understandable.

### 5. Add optional settlement confirmation

Problem:

- Currently one person can record a payment as final.
- In a trusted group this may be acceptable, but confirmation would reduce confusion.

Plan:

- Keep the current simple "record payment" flow as the default.
- Add an optional lightweight state if needed:
  - `recorded`
  - `confirmed`
  - `reversed`
- Let the receiver confirm a recorded settlement.
- Do not block balance calculations on confirmation unless the group wants stricter accounting.

Validation:

- Receiver can confirm an incoming settlement.
- Unconfirmed settlements are visually distinct.
- The group can still operate without payment-provider integration.

### 6. Explain balances by bag

Problem:

- Users can see what they owe or are owed, but not why.
- For shared costs, people need enough detail to trust the number.

Plan:

- Add a "breakdown" view on the settle page.
- For each finished bag, show:
  - bag name and price
  - who registered/paid for it
  - total cups logged
  - current user's cups
  - current user's share
  - net effect on current user's balance
- Keep the main settlement summary simple.

Validation:

- A user can trace their balance back to specific bags.
- Bag-level shares add up to the displayed balance.
- Empty or zero-cup bags are handled clearly.

## P2: Group Management Polish

### 7. Edit profile display name

Problem:

- Profiles exist, but users cannot edit how their name appears.
- Email local-parts are not always friendly display names.

Plan:

- Add a profile form for display name.
- Update `profiles.full_name` or `profiles.username`, depending on the chosen display rule.
- Keep a sensible fallback to email local-part.

Validation:

- A user can change their displayed name.
- Activity feed, leaderboard, profile, members list, and settle page use the updated name.

### 8. Rename group

Problem:

- A group name can be entered incorrectly or become outdated.
- There is no group settings page.

Plan:

- Add a small group settings section on the profile page.
- Let the owner rename the group.
- Apply server-side length and empty-string validation.

Validation:

- Owner can rename the group.
- Non-owner cannot rename the group.
- The top-bar group badge and profile group card update.

### 9. Transfer ownership without leaving

Problem:

- Ownership transfer only appears as part of leaving the group.
- A group may want to change owner while the current owner remains a member.

Plan:

- Add a standalone ownership transfer control for the owner.
- Require confirmation before transfer.
- Reuse the fixed server-side ownership transfer path from the security TODO.

Validation:

- Owner can transfer ownership and stay in the group.
- New owner sees owner controls.
- Old owner loses owner-only controls.

## P3: Usability Improvements

### 10. Manual coffee log adjustment

Problem:

- People may forget to log a cup immediately.
- The app only supports logging "now".

Plan:

- Add an optional manual timestamp flow.
- Keep the default tap-to-log path fast.
- Consider limiting backdated logs to the current day for simplicity.

Validation:

- A user can add a missed coffee for today.
- Rankings and activity feed sort correctly.
- Settlement math uses the corrected log.

### 11. Log multiple cups

Problem:

- Sometimes a user may need to log more than one cup.
- Repeated tapping is possible but clumsy and error-prone.

Plan:

- Add a small quantity control in the bean picker or an advanced log sheet.
- Keep the main button as one-tap for one cup.
- Apply a reasonable maximum per action to avoid mistakes.

Validation:

- Logging two or three cups creates the correct number of logs or a semantically equivalent record.
- Counts, bean depletion, and settlement math update correctly.

### 12. Lightweight audit trail

Problem:

- Trusted groups still need context when money-affecting entries change.
- Without an audit trail, corrections may look mysterious.

Plan:

- Record basic events for:
  - coffee log undo
  - bean edit
  - bag finished/reopened
  - settlement recorded/reversed/confirmed
- Show recent audit events in a compact group activity area.
- Keep this simple and avoid building a full admin console.

Validation:

- Corrections are visible to group members.
- Audit records include actor, action, target, and timestamp.

## Suggested Product Order

1. Undo own coffee logs.
2. Edit bean details.
3. Reopen finished bags.
4. Settlement reversal.
5. Balance breakdown by bag.
6. Profile display name editing.
7. Group rename and standalone ownership transfer.
8. Manual timestamp and multi-cup logging.
9. Lightweight audit trail.

## Notes

- The security TODO remains the priority before shipping beyond local testing.
- For this trusted-group scope, optimize for clarity and correction over heavy permissions.
- Any feature that changes balances should be server-validated and reflected consistently across home, beans, rankings, profile, and settle pages.
