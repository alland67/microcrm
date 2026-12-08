---
name: setquerydata-refetch-race
description: MicroCRM mutations that write the response into the cache with setQueryData (T-13 complete/reopen) get overwritten by a to-dos refetch already in flight; probe with a held GET
metadata:
  type: project
---

Spec 005's plan chose "setQueryData from the 200, no refetch" for complete/reopen. In T-13 (2026-12-08) a scratch probe showed the gap: hold a to-dos GET (`queryClient.invalidateQueries`), toggle with an immediate 200, then release the GET carrying stale data. The checkbox flipped back to unchecked. I rated it Should-fix (planner note, then test-writer, then implementer). The fix I suggested: after `setQueryData`, if `isFetching({ queryKey })` is non-zero, `void invalidateQueries` (its default `cancelRefetch` cancels the stale fetch silently).

**Why:** focus refetch (stale time 0) and the add-form invalidation make "a GET already in flight" realistic, and the happy-path tests never hold one.

**How to apply:** for every hook that writes a response into the cache (T-17 update contact, any `setQueryData`), run the held-GET probe. Related: [[awaited-invalidation-in-mutation-onsuccess]], [[route-id-vs-api-id]].
