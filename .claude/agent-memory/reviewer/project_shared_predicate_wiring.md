---
name: shared-predicate-wiring-mutant
description: MicroCRM plans' "predicate returns false for any error" mutants get killed only via unit tables of the shared fn; inline the mutant at the hook call site too
metadata:
  type: project
---

In 005 T-21 (2026-12-08), `refetchUnlessNotFound` (lib/queryClient.ts) was used for `refetchOnWindowFocus`/`refetchOnReconnect` in `useContact` and `useContactTodos`. The plan's "false for any error" mutant was killed by the unit table. But inlining `(q) => !q.state.error` in both hooks passed all 569 tests, because the page tests only exercise 404. I rated it Should-fix for the test-writer: add a page test where a 500 is followed by focus and a refetch IS sent.

**Why:** unit tests of a shared predicate don't prove that the call sites keep the default behavior for other cases.

**How to apply:** when a plan adds a shared policy fn (retry, refetch, etc.), mutate both the fn and the call site (inline a broader or narrower version). Probe recipe: `focusManager.setFocused(true)` / `onlineManager.setOnline(false→true)` in `act`, restore in `onTestFinished`. Side fact: a `(query: {state:{error: unknown}}) => boolean` option makes TS infer TError=unknown, so explicit `useQuery<T, Error>` generics are needed and legitimate. Related: [[tanstack-pending-reset]], [[plan-case-lists-leave-mutants]].
