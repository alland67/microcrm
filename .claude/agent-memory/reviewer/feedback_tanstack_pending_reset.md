---
name: tanstack-pending-reset
description: TanStack Query v5 resets a no-data query to pending/error:null on refetch; makes `|| isError` loading clauses untested and lets isNotFound(error) checks flicker
metadata:
  type: project
---

TanStack v5's fetch reducer behaves differently depending on whether the query has data:
- **No data:** a refetch sets `status: 'pending'` and `error: null`.
- **Has data:** the status stays `success`/`error`, and the error is kept.

Two consequences, both seen in 005 T-09 (2026-12-07):
1. In the plan's loading predicate `isFetching && (!data || isError)`, the `|| isError` half only matters for: loaded, refetch fails, Try again. Tests of Try again after a first-load failure don't need it. Dropping it, or swapping in `isPending`, passed every test.
2. A "not found" screen driven by `isNotFound(query.error)` drops out while a no-data query refetches (window focus, reconnect, or invalidate). If a sibling query still has data (the contact during a to-dos 404), the deleted entity's details flash back. I confirmed this with a scratch probe test using `refetchQueries` and a held 404. Rated Should-fix.

**Why:** the plans in this repo write these predicates on purpose, but the tests usually exercise only first-load paths.

**How to apply:** for any loading/error/not-found predicate, ask which state makes each clause matter. Mutate each clause in a scratch copy. For 404 screens, probe a refetch after not-found. Related: [[render-rule-predicates]], [[tz-guard-needs-forks-pool]] (scratch recipe; remove the node_modules symlink with `unlink`, because `rm` on it inside a compound command was permission-denied).
