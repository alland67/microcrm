# 005: Review log

## T-01: 2026-12-07: APPROVE

**Scope reviewed:** uncommitted working tree on `feat/005-web-contact-detail-edit-delete` against 6511b2c: `web/src/api/client.ts` and `web/src/api/client.test.ts`. The diff also has the tasks.md status `[~]`. No dependency changes (`package.json` / lockfile untouched). `.vscode/` is untracked and not part of this task.

**Checks:** `FRONTEND_TEST_CMD` pass, 313/313 (13 files; `client.test.ts` has 41) · `LINT_CMD` pass (dotnet format clean, oxlint clean) · `TYPECHECK_CMD` pass · web `BUILD_CMD` pass · `prettier --check` clean on both files. The orchestrator reported the backend at 649/649. The backend is untouched, so I didn't rerun it. `fetch(` appears only in `api/client.ts`, and `web/src` has no `console.`.

**Plan conformance:** the signatures match plan "API client, additions" exactly: `apiPut<TResponse>(path, body, options?)`, `apiDelete(path, options?): Promise<void>` and `isNotFound(error: unknown): error is ApiError`. PUT sends `Content-Type` and `JSON.stringify(body)`, and DELETE sends neither. Every method sends `Accept`. A 204 resolves `undefined` for any method without reading the body, and other 2xx responses keep the non-JSON → `unexpected` rule. Error classification is unchanged: a 404 stays `kind: 'unexpected'`. The diff only adds tests, so no spec 004 test was edited (including `rejects a 404 problem as kind unexpected with its status [AC-043]`). The code is minimal: no hooks, routes, or extra kinds.

**Coverage against the T-01 test list:** each bullet in tasks.md has a matching test (`client.test.ts:263-367`).

| AC / NFR (foundation) | Test(s) | Adequate? |
|---|---|---|
| AC-040 (PUT) | `apiPut sends PUT ... [AC-035]` (:263); 409 → conflict (:287); 400 → validation (:296) | yes. Tags are off, see finding 1 |
| AC-057 / AC-058 (DELETE, 204) | `apiDelete sends DELETE ... empty 204 [AC-057]` (:307); `apiPost resolves undefined for a 204 ... [AC-018]` (:331) | yes. Tag on :331 is off, see finding 1 |
| AC-008 / AC-018 / AC-044 / AC-059 (404 → `isNotFound`) | `apiDelete rejects a 404 ... isNotFound is true [AC-059]` (:339); `isNotFound is false for %s [AC-008]` table (:349) | yes. One survivor, see finding 2 |
| NFR-003 | existing Accept/path tests; Accept asserted on PUT and DELETE; grep | yes |
| NFR-005 | `keeps request values out of the error message of a failed apiPut` (:359); grep | yes |

**Mutation (scratch copy, 9 mutants on `client.ts`):** 8 killed: 204 branch removed (2 tests fail), 204 rule keyed on DELETE instead of status (1), PUT without Content-Type (1), DELETE sending a body (1), `apiPut` sending POST (3), `isNotFound` on any status ≥ 400 (2), `isNotFound` true for any `ApiError` (3), empty-body rule applied to every 2xx (4). One survived: dropping the `instanceof ApiError` check in favor of a duck-typed `status === 404` (finding 2).

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | test-writer | web/src/api/client.test.ts:263, 287, 296, 331 | The spec 004 T-01 review accepted foundation tags that name the downstream AC. That only works for traceability when the tag names the AC that actually depends on the behavior. Four tags here point at the wrong AC. `:263` (apiPut sends PUT) is tagged `[AC-035]`, but AC-035 is the to-do complete/reopen 404, which is a POST. PUT is AC-040. `:287` (PUT 409) is tagged `[AC-040]`, but the update 409 is AC-043. `:296` (PUT 400 validation) is tagged `[AC-040]`, but the update 400 is AC-042. `:331` (apiPost 204) is tagged `[AC-018]`, but AC-018 is a to-dos GET 404 and has nothing to do with a 204. The per-status 204 rule backs AC-058. Wrong tags will mislead the FINAL traceability matrix and anyone grepping an AC ID. The other tags are acceptable: AC-057 on the DELETE test, AC-059 on the delete 404, AC-008 on the `isNotFound` false table, and the NFR tags. | Retag only: `:263` → `[AC-040]`, `:287` → `[AC-043]`, `:296` → `[AC-042]`, `:331` → `[AC-058]`. The names keep the same meaning and no assertion changes. |
| 2 | Nit | test-writer | web/src/api/client.test.ts:349-357 | The `isNotFound` false table has no non-`ApiError` value that carries `status: 404`. A duck-typed `(error as any)?.status === 404` therefore passes all 41 tests, and the `instanceof ApiError` guard that the plan's type predicate relies on isn't pinned. The table covers every row tasks.md lists, so this isn't required. | Optional: add the row `['a plain object with status 404', { status: 404 }]`. |
| 3 | Nit | implementer | web/src/api/client.ts:139-142 | `return undefined as T` means `apiPost<Contact>` / `apiPut<Contact>` are typed as never `undefined`, even though a 204 makes them resolve `undefined`. This is harmless for this spec's endpoints (PUT and the POSTs answer 200/201, per the plan's HTTP table), and the plan mandates a per-status rule. | No change needed now. If a later spec adds a 204 POST or PUT, type that call as `apiPost<void>`. |

**Notes:**
- TDD discipline: the work is uncommitted, so I can't confirm from history that RED came before GREEN. The mutation results show that the new tests do demand the new code: removing the 204 branch, the PUT method, the PUT Content-Type, or `isNotFound`'s status check each fails at least one test. Rely on the orchestrator's RED evidence for the ordering.
- Security: there's no new input surface. The `/api/` path guard still applies to PUT and DELETE. Error messages stay fixed per status (NFR-005 test at :359). Callers own `encodeURIComponent` for `{id}` (plan), and later tasks need to check it.
- Carry-forward: T-17/T-20/T-12 should tag their page tests with the AC they actually exercise. AC-044 has no client-level tag here, and that's fine because T-17 owns it.

## T-02: 2026-12-07: APPROVE

**Scope reviewed:** uncommitted working tree on `feat/005-web-contact-detail-edit-delete` against 80a203d: `web/src/lib/queryClient.ts` (new), `web/src/lib/queryClient.test.tsx` (new), `web/src/main.tsx`, and the tasks.md status `[~]`. No dependency changes. `.vscode/` is untracked and not part of this task.

**Checks:** `FRONTEND_TEST_CMD` pass, 328/328 (14 files; `queryClient.test.tsx` has 15, file wall time about 8.3 s) · web lint (oxlint) pass · `TYPECHECK_CMD` pass · web build pass · `prettier --check` clean on the three files. The backend is untouched; the orchestrator reported 649/649 and I didn't rerun it.

**Plan conformance:** matches plan "Retry policy" exactly: `MAX_QUERY_RETRIES = 1`, `shouldRetryQuery` returns false for an `ApiError` with 400 <= status <= 499 and `failureCount < 1` otherwise (5xx, `status: null`, non-`ApiError` errors). `createQueryClient()` sets only `queries.retry`; mutations keep TanStack's default and `retryDelay` stays default. `main.tsx` uses `createQueryClient()`. `renderWithProviders` still defaults to `retry: false` (unchanged). No per-query `retry` override exists anywhere in `web/src` that would bypass the app-wide policy. Nothing beyond AC-061.

**Coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-061 (4xx: no retry, error state after one attempt) | unit table 400/404/409/422/499; component 404 and 400 with a 1.5 s settle, one GET | yes |
| AC-061 (other failures: at most one retry, then error state) | unit table 500/502/null/TypeError/Error at counts 0 and 1; component all-500 → alert, then two GETs after a 2.5 s settle | yes |
| AC-061 (applies to the running app's configuration) | `createQueryClient` identity check on `queries.retry`, `mutations.retry` undefined; component tests render `<App />` with `createQueryClient()` | yes (`main.tsx` wiring is by inspection; it's a one-line diff) |

**Mutation (scratch copy, 4 mutants):** all killed. `failureCount < 2` → 6 fail (5 unit + all-500). Factory with an inline predicate that retries twice → 2 fail (identity + all-500). Factory with an inline but correct predicate → 1 fail (identity). Factory with `retry: false` → 3 fail, **including the 500-then-200 test**.

**On the 500-then-200 test not going red against `new QueryClient()`:** acceptable, not a test gap. TanStack's default (retry 3) also satisfies "retries a 5xx and shows the table when it succeeds", so no test of that behavior can fail against it. The test is a positive control for the "do retry 5xx" half of AC-061: it fails against `retry: false` and against any predicate that refuses 5xx (mutant above). The "at most once" half is pinned by the all-500 test (fails against default retry 3 and against `n < 2`). Together the pair pins "exactly one retry on 5xx". The constitution's RED also held at file level: the test file couldn't import `createQueryClient` before T-02.

**Timing and flakiness:** the settles are sized correctly. The 1.5 s settle on 404/400 covers TanStack's 1 s first-retry delay, so a wrongly retried 4xx is seen. The 2.5 s settle after the all-500 alert covers the 2 s delay before a hypothetical second retry. In the passing case no further request can occur, so a slow machine can't produce a false failure from the settles themselves. A slow machine could only make a regression pass (a late extra request), which is a weaker-detection risk, not a flake. The `findBy… { timeout: 3000 }` gives 2 s headroom over the 1 s retry. Cost: about 7.7 s of real time in one file; files run in parallel, so the full suite went to about 9 s wall. Acceptable for one file; don't repeat this pattern in other files (see finding 1 and the carry-forward).

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | test-writer | web/src/lib/queryClient.test.tsx:84-95 | `retries at most once when every attempt answers 500` measured 3524 ms against Vitest's default 5000 ms `testTimeout` (no override in `vite.config.ts`). That's 1.5 s headroom; a loaded CI runner that slows the render or the 1 s retry could time the test out while the behavior is correct. The 404/400 tests (about 1.6 s) are fine. | Pass an explicit per-test timeout, e.g. `it('…', async () => { … }, 10_000)`. No assertion or settle change. |
| 2 | Nit | test-writer | web/src/lib/queryClient.test.tsx:48 | The `mutations.retry` undefined check only proves the factory doesn't set it; it isn't a behavioral check that mutations don't retry. It matches the task's listed test exactly, and mutation retry isn't part of AC-061's text, so no change is required. | None needed. |

**Notes:**
- Security: no new input surface; the retry predicate reads only `status`. No logging.
- Carry-forward: later tasks should keep using `renderWithProviders`' default `retry: false` client. Only this file should render with `createQueryClient()`, so the 1 s retry delay isn't paid elsewhere in the suite.

## T-03: 2026-12-07: APPROVE

**Scope reviewed:** uncommitted working tree on `feat/005-web-contact-detail-edit-delete` against c95e9de: new `web/src/lib/notice.ts`, `notice.test.ts`, `web/src/components/AppLayout.test.tsx`, `web/src/features/contacts/contactNotices.ts`; modified `AppLayout.tsx` (+ `.module.css`), `ContactsPage.tsx`, `NewContactPage.tsx`, `App.test.tsx`, `ContactsPage.test.tsx`, `ContactsPage.search.test.tsx`, `NewContactPage.test.tsx`, `test/renderWithProviders.tsx` (+ test), tasks.md `[~]`. `.vscode/` is untracked and not part of this task.

**Checks:** `FRONTEND_TEST_CMD` pass, 349/349 (16 files) · web lint (oxlint) pass · `dotnet format --verify-no-changes` pass · `TYPECHECK_CMD` pass · web build pass. No `.skip`/`.only`/`.todo` in web tests. Backend untouched; orchestrator reported 649/649, not rerun.

**Spec 004 test edits (constitution §2 check):** the diff of the spec 004 test files contains only the owner-approved edits.
- Plan item 1 (Q7): `ContactsPage.test.tsx` HEAD lines 160 and 173, `ContactsPage.search.test.tsx` HEAD lines 396 and 453: `screen.queryByRole('status')` → `within(screen.getByRole('main')).queryByRole('status')`. Nothing else in those tests changed. They keep their strength: the only `status` inside `main` on the list page is `Loading contacts…`.
- Plan item 2: `ContactsPage.test.tsx` HEAD lines 148, 211, 253 and `ContactsPage.search.test.tsx` HEAD line 183: `findByRole('status')` scoped to `main`, `toHaveTextContent('Loading contacts…')` unchanged (prettier rewrapped onto three lines).
- Plan item 3: `NewContactPage.test.tsx` lost exactly `GoToListWithState`, the `shows the confirmation for well-formed state (proves the harness) [AC-045]` test, and the `%s as state [AC-045]` table, plus the `useEffect`/`useNavigate` imports only they used. The rewritten table in `AppLayout.test.tsx:20-38` has the same eight states with the key renamed `createdContactName` → `notice` (a string `'Contact created'`, `42`, `null`, `{}`, `['Ada']`, `{ notice: 5 }`, `{ notice: null }`, `{ notice: { first: 'Ada' } }`) plus `{ notice: '' }`. It asserts the list still renders (same two assertions as before) and the region is empty, which is stronger than the old `queryByText(/created\./)`. The well-formed test now asserts the notice is inside the region and not inside `main` (stronger than the old page-wide `findByText`).
- The remaining spec 004 AC-045/AC-046 tests (`returns to /contacts …`, `names a first-name-only …`, `shows no confirmation on the list before any create`, `stays on the create page …`, the second-GET test, and the AC-044 retry test at :791) are untouched and pass; `findConfirmation`'s `closest('[role="status"]')` is now satisfied by the region, as tasks.md anticipated. They are rewritten in T-07.

**Plan conformance:** `AppLayout.tsx:17-19` renders one `<div role="status" aria-label="Notifications">` between `<header>` and `<main>`, present on every render, with `{notice !== null && <p key={location.key}>…</p>}`. `readNotice` reads `useLocation().state` through a type guard and accepts only a non-empty string `notice` (plan "Notices" signature). `ContactsPage.tsx` no longer reads location state; `readCreatedContactName` and its status paragraph are gone, and the only remaining `role="status"` in it is the `Loading contacts…` indicator. `NewContactPage.tsx` navigates with `noticeState(createdNotice(name))` to `/contacts` (AC-052's destination change is T-07, as tasks.md says). `renderWithProviders` gains `routeState`, used as the initial entry's state via `parsePath`; without it the entry stays a bare string, so existing tests are unaffected (pinned by `has null state when no routeState is given`). `ContactsPage.module.css` `.message` is still used. Nothing beyond AC-004/AC-005; `useNoticeHere` is correctly deferred to the to-do task.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-004 (region present from first render, empty, on every page) | `App.test.tsx` `has an empty Notifications region outside main from the first render on %s` (`/contacts`, `/contacts/new`, `/nope`; synchronous `getByRole`) | yes. Detail route row is T-04 |
| AC-004 (notice placed inside the region) | `AppLayout.test.tsx` `shows a well-formed notice in the Notifications region`; `NewContactPage.test.tsx` `findConfirmation` (end-to-end create → region) | yes |
| AC-004 (malformed state shows nothing, page still renders) | `AppLayout.test.tsx` `leaves the region empty … %s as state` (9 rows); `notice.test.ts` `returns null for %s` (10 rows), `returns the text`, round-trip | yes |
| AC-005 (navigating away clears the notice) | `AppLayout.test.tsx` `clears the notice when the New contact link is followed`, `clears the notice when the Contacts nav link is followed from another page` | yes (see Nit 1) |

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Nit | test-writer | web/src/components/AppLayout.test.tsx:40-54 | `clears the notice when the New contact link is followed [AC-005]` never asserts the notice was shown before the click, so on its own it would pass vacuously if the notice were never rendered. The sibling test (:56) and the AC-004 test do assert presence first, so the suite as a whole is not weakened. | Optional: `expect(within(region()).getByText(NOTICE)).toBeInTheDocument()` before the click. |
| 2 | Nit | test-writer | web/src/features/contacts/NewContactPage.test.tsx:244 | `renderAt(route, ui = <App />)`: the `ui` parameter was only used by the removed `GoToListWithState` tests and is now dead. | Optional: drop the parameter (can ride along with the T-07 rewrite). |
| 3 | Nit | test-writer | web/src/components/AppLayout.tsx:18 | The `key={location.key}` re-announcement of an identical repeated notice isn't pinned by a test (the plan assigns it to the owner's NFR-008 screen-reader check), and "between header and main" is checked only as "not inside main". Both are correct by inspection. | None required. If cheap, T-12 (to-do-added notice, the realistic repeat case) could assert that the `<p>` node is replaced on a second identical notice. |

**Notes:**
- Security: history state is untrusted input; `readNotice` validates it and React escapes the text. No logging, no new dependency.
- TDD order: uncommitted work, so ordering relies on the orchestrator's RED evidence. The new tests do demand the code: without the region, `App.test.tsx` and all of `AppLayout.test.tsx` fail; without the `''` check, the `{ notice: '' }` rows fail.
- Carry-forward: T-04 adds the detail-route row to the App region test; T-07 rewrites the remaining AC-045/AC-046 tests and should keep `findConfirmation` scoped to the region (`within(screen.getByRole('status', { name: 'Notifications' }))`) rather than `closest('[role="status"]')`, which the loading indicator could also satisfy on other pages.
