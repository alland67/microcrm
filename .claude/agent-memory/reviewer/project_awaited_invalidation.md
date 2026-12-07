---
name: awaited-invalidation-in-mutation-onsuccess
description: MicroCRM web mutation hooks with `onSuccess: () => queryClient.invalidateQueries(...)` (arrow returns the promise) hold isPending and delay per-call onSuccess until the refetch settles
metadata:
  type: project
---

TanStack v5 awaits a promise returned from a hook-level `onSuccess` before the mutation settles. An arrow function like `onSuccess: () => queryClient.invalidateQueries(...)` returns that promise. As a result:
- the mutation stays `isPending` (so `Adding…`/`Saving…` stays up and the button stays disabled), and
- the per-call `mutate(..., { onSuccess })` callback (reset the form, focus, notice) waits until the list refetch finishes, including retries.

Seen in 005 T-11 (2026-12-07), `useCreateTodo`. I proved it with a scratch probe that held the to-dos GET after the 201. The tests stayed green because the refetch is instant. I rated it Should-fix: use `void invalidateQueries(...)` in a block body, or have the plan record that the wait is intended. `removeQueries` (useCreateContact) is synchronous and doesn't have this problem.

**Why:** success feedback then depends on a second, unrelated request. If that GET hangs, the form shows its pending state even though the item was created, so the owner may re-submit and create a duplicate.

**How to apply:** in every `useMutation` (T-13 `useSetTodoDone` onError invalidate, the update/delete hooks), check whether `onSuccess`/`onError` returns a promise. Probe this with a held follow-up GET. Related: [[route-id-vs-api-id]], [[tanstack-pending-reset]].

Scratch cleanup: `unlink` the node_modules symlink works. `rm -rf` and `find -delete` on the scratch dir were both denied (2026-12-07), so report the leftover dir instead of fighting it.
