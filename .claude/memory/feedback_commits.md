---
name: Commit grouping preference
description: How to structure commits when the user asks to commit changes
type: feedback
---

Group commits by utility/concern — not one big commit for everything, not one per file.

**Why:** Makes history easier to read and revert selectively.

**How to apply:** When committing a session's worth of changes, split by logical unit (e.g. one commit for a feature, a separate one for a bug fix, another for a refactor) rather than by file or as one monolithic commit.
