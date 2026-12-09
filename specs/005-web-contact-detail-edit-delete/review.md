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

## T-04: 2026-12-07: APPROVE

**Scope reviewed:** uncommitted working tree on `feat/005-web-contact-detail-edit-delete` against d4db411: new `web/src/features/contacts/ContactDetailPage.tsx` (+ `.module.css`, `.test.tsx`), `ContactDetails.tsx`, `web/src/test/msw/contactHandlers.ts`; modified `App.tsx`, `App.test.tsx`, `api/types.ts`, `features/contacts/useContacts.ts`, `test/msw/fixtures.ts`, `test/msw/handlers.ts`, tasks.md `[~]`. `.vscode/` is untracked and not part of this task; it must not be committed with it.

**Checks:** `FRONTEND_TEST_CMD` pass, 356/356 (17 files); `App.test` + `ContactDetailPage.test` rerun alone: 19/19, no act/console warnings · web lint (oxlint) pass · `TYPECHECK_CMD` pass · web build pass. No backend files changed; orchestrator reported 649/649 and `dotnet format`, not rerun.

**Plan conformance:** route `contacts/:id` sits after `contacts/new`, so `new` still matches first. `contactKeys` matches plan "Contacts hooks" exactly (`all`, `lists()`, `list(p)` → `['contacts','list',p]`, `detail(id)`). `useContact` requests `/api/contacts/${encodeURIComponent(id)}` with the abort signal (plan "HTTP calls": `{id}` always encoded), and the Edit link encodes too. Loading rule is plan "Rendering rules" rule 2 verbatim. `Todo` matches the plan DTO; `UpdateContactRequest`/`CreateTodoRequest` are correctly left to their tasks. `aTodo`, `todosPage`, the default to-dos handler, and `serveContact` are the test helpers tasks.md lists. The Delete button opens nothing (done-when). Nothing beyond the in-scope ACs.

**Rulings on the orchestrator's points:**
1. **`aria-label` on `<dt>`:** not acceptable as the long-term shape, but not blocking. I confirmed with `dom-accessibility-api` (the library Testing Library uses) that a bare `<dt>Notes</dt>` has accessible name `""`: `term` takes its name from author only, so the test as written can't find it without the attribute. The attribute exists only to satisfy a test query, which inverts the conventions' rule ("query ... the way a user would"; a user sees the text, not a name). Real-world screen-reader harm is small (VoiceOver substitutes the label for identical content; NVDA browse mode mostly ignores `aria-label` on non-interactive elements), so it isn't an a11y bug. It's a maintenance hazard, though: two copies of the label that can drift, plus markup the plan's UI table doesn't call for (the plan lists `aria-label` explicitly where it wants one, e.g. the Notifications region and the To-dos list). See finding 1. It's cheap to fix in this task before commit.
2. **Loading / `return null`:** acceptable as an interim state. A failed request does **not** leave a permanent `Loading contact…`: once the final attempt fails, `isFetching` is false, so rule 2 is false and the page renders `null` (empty `main`, shell and Notifications region intact). Under the app's retry policy (T-02), a 5xx shows `Loading contact…` through the one retry (about 1 s), then the empty page; a 404 is empty at once. AC-006 only governs "while the request has not completed", and AC-008/009/010 are T-05's ACs, so nothing in-scope is violated. T-05 must replace `return null` (ContactDetailPage.tsx:18) with plan rules 1 and 3. Rule 1 (not found) has to come *before* the loading check, per the plan. Carry-forward below.
3. **AC-004 detail-row test passing at RED:** acceptable as a guard. It is the row tasks.md assigns to T-04, and it pins that the detail page doesn't render its own `status` named Notifications or put content in the region on first render. Its weakness is that it doesn't prove the detail route rendered: it would also pass if `contacts/:id` fell through to `NotFoundPage`. The AC-002 tests cover the route, so the suite isn't weaker. See Nit 2 for an optional strengthening.
4. **Query-key reshape:** no spec 004 test file is in the diff (`git diff --stat`: the only test files touched are `App.test.tsx`, which gained one test with no removed lines, and the test-helper files). Nothing in `web/src` outside `useContacts.ts` references `contactKeys` or a literal `['contacts', …]` key. `useCreateContact` still does `removeQueries({ queryKey: contactKeys.all })`. `['contacts']` prefix-matches `['contacts','list',…]` (and `['contacts','detail',…]`), so the post-create list reset behaves as before. The spec 004 AC-046 second-GET test stays green.
5. **`encodeURIComponent`:** present in `useContacts.ts:38` and the Edit link (`ContactDetailPage.tsx:24`). No test exercises a reserved character in the id. AC-002 doesn't require one, and the non-GUID 404 case is T-05's (`not-a-guid` has no reserved characters). Correct by inspection. See Nit 3.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-002 | `ContactDetailPage.test.tsx` `opens /contacts/{id} directly with one GET and shows the display name as the heading` | yes (exact path, method, count = 1) |
| AC-004 (detail row) | `App.test.tsx` `has an empty Notifications region outside main from the first render on /contacts/{id}` | yes, as a guard (ruling 3) |
| AC-006 | `shows a loading status and no details, to-dos, Edit or Delete while the request is held` | yes. `status` scoped to `main`, all five absences, heading after release |
| AC-007 (labels, order, values) | `shows the six labelled fields in order, each followed by its value` | yes. Terms and definitions in order by `textContent` |
| AC-007 (`Not set`, first-name-only heading) | `shows Not set for each null field and names a first-name-only contact by first name` | yes |
| AC-007 (Notes keep line breaks) | `keeps the line break in Notes` | partial, by design: jsdom has no layout, so the test proves the `\n` reaches the DOM, not that it renders as a break. Removing `white-space` from the CSS would leave it green. The visible break rests on `ContactDetailPage.module.css:7` by inspection (and the owner's manual check). |
| AC-011 | `shows an Edit link to /contacts/{id}/edit and a Delete contact button` | yes (exact `href`) |

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | test-writer, then implementer | web/src/features/contacts/ContactDetailPage.test.tsx:116; web/src/features/contacts/ContactDetails.tsx:19 | `getByRole('term', { name: 'Notes' })` only works because production adds `aria-label={label}` to every `<dt>`, duplicating the visible text purely for the test (ruling 1). | Test-writer: find the term the way a user would, e.g. `const notesTerm = screen.getAllByRole('term').find((t) => t.textContent === 'Notes')` (or `screen.getByText('Notes', { selector: 'dt' })`), keeping the `nextElementSibling` / `textContent` assertion unchanged. Then implementer: drop `aria-label` from the `<dt>`. Suite stays green; no assertion weakened. |
| 2 | Nit | test-writer | web/src/App.test.tsx:95-104 | Passes even if `contacts/:id` falls through to `NotFoundPage` (ruling 3). | Optional: after the synchronous assertions, `await screen.findByRole('heading', { level: 1, name: <display name> })` and assert the region is still empty. That ties the row to the detail page and to "empty unless a notice applies" after load. |
| 3 | Nit | test-writer | web/src/features/contacts/ContactDetailPage.test.tsx | No test pins that the id is URL-encoded in the GET (plan "HTTP calls"). | Optional, can go with T-05's non-GUID test: e.g. route `/contacts/a%3Fb`, assert the recorded GET's `pathname` is `/api/contacts/a%3Fb` and no `search` is present. |
| 4 | Nit | implementer | web/src/features/contacts/ContactDetailPage.module.css:7; ContactDetails.tsx:2 | (a) `white-space: pre-wrap` where the plan's UI table says `pre-line`. `pre-wrap` also keeps leading and repeated spaces, which fits "values are shown as returned" better, so keep it. The documenter should record `pre-wrap` when the plan/conventions are reconciled. (b) `ContactDetails.tsx` imports the page's CSS module instead of its own `ContactDetails.module.css` (conventions: "CSS modules sit next to their component as `Component.module.css`"). | (a) none in code. (b) optional: move the `.details` rules to `ContactDetails.module.css`. |

**Notes:**
- Security: the id from the address is encoded before it reaches the URL. Values render as React text (escaped). No logging, no new dependency.
- TDD order: uncommitted work, so ordering relies on the orchestrator's RED evidence. Every AC-002/006/007/011 test needs the route and page (no route means a `NotFoundPage` heading and no GET), so they demand the code. AC-004's row is a guard (ruling 3).
- Carry-forward for T-05: put rule 1 (`isNotFound`) before the loading check and replace `return null` with the rule 3 error state. Once ErrorAlert lands, `if (!contact.data) return null` should be unreachable or gone. Don't let a 404 show `Loading contact…` (with T-02's policy it won't retry, but the order still matters for the to-dos 404 in T-09).
- Carry-forward for docs: `docs/conventions.md` still shows the old key example `['contacts', { page, search }]`; the plan already lists this for the documenter.

## T-05: 2026-12-07: CHANGES_REQUESTED

**Scope reviewed:** uncommitted working tree on `feat/005-web-contact-detail-edit-delete` against 1f15a22: new `web/src/components/ErrorAlert.tsx` (+ `.module.css`), `web/src/features/contacts/ContactNotFound.tsx`; modified `ContactDetailPage.tsx`, `ContactDetailPage.test.tsx`, `ContactsPage.tsx`, `ContactForm.tsx`, tasks.md `[~]`. `.vscode/` is still untracked and not part of this task; don't commit it.

**Checks:** `FRONTEND_TEST_CMD` pass, 362/362 (17 files) · web lint (oxlint) pass · `TYPECHECK_CMD` pass. No backend files changed; orchestrator reported backend 649/649 and `dotnet format` clean, not rerun. `grep -rn 'role="alert"' web/src` outside tests: only `components/ErrorAlert.tsx:6` (done-when met).

**Rulings on the orchestrator's points:**
1. **Rendering order:** rule 1 (`isNotFound(contact.error)`) comes before the loading check, then loading (rule 2 verbatim). A 404 can't flash the alert: rule 1 returns first whenever the error is a 404, including during a later refetch. With T-02's `shouldRetryQuery` a 404 is final after one attempt, so `Loading contact…` ends as soon as the response arrives. The `isNotFound(todos.error)` half of rule 1 belongs to T-09 (AC-018); no to-dos query exists yet. **Rule 3 deviates from the plan**, though: the code tests `!contact.data` where the plan says `contact.isError`. See finding 1.
2. **`[AC-002]` id-encoding test passing at RED:** it's fine as a guard. It's my T-04 Nit 3, and it does catch a regression: without `encodeURIComponent` in `useContact`, `a?b` would go out as path `/api/contacts/a` with search `?b`, and both the `pathname` and `search` assertions would fail. It demands no new code, so it doesn't break TDD.
3. **NFR-006 refactor:** `git diff --stat` shows no spec 004 test file changed. The only test file touched is `ContactDetailPage.test.tsx`, which only adds lines. The list alert and form alert tests stay green. The form alert's look changed from the small `FieldError` text (0.875rem, 0.25rem top margin) to the ErrorAlert style (body size, `margin: 1rem 0`, inner `p` margin 0). The list alert lost its default inner paragraph margins. **This is in scope, not an unasked visual change.** NFR-006 names "spec 004's ... create-form alert" and requires "one shared error style (error colour, consistent spacing, no extra paragraph margins inside), defined once". Keeping the form alert small would mean two alert styles, which is what Finding 32 asked us to remove. Inline field errors (`<p className={fieldErrorStyles.fieldError}>`, not `role="alert"`) keep the small style, which is correct. Flag it for the owner's NFR-008 visual check.
4. **Try again:** `onClick={() => void contact.refetch()}`. The AC-010 test holds the second GET and confirms `Loading contact…` is a `status` inside `main` with no `alert`. It then releases the GET, sees the heading and no alert, and counts exactly two GETs for the id. Adequate.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-002 (encoding guard) | `keeps an id that needs encoding encoded in the request path [AC-002]` | yes, as a guard (ruling 2) |
| AC-008 | `shows Contact not found with a link to the list after a 404, and nothing else [AC-008]`; `shows the same Contact not found state for an id that is not a GUID [AC-008]` | yes. Heading level 1, exact `href`, no alert/To-dos/Edit/Delete. The "no to-dos request" assertion is vacuous until T-06 adds the query, but it becomes a real guard then |
| AC-009 (initial load) | `shows an alert with Try again and no contact or To-dos after a 500 [AC-009]`; `shows the same alert and Try again after a network error [AC-009]` | yes for a first-load failure |
| AC-009 (refetch of a loaded contact fails) | none | **no**, see finding 1 |
| AC-010 | `repeats the request on Try again, shows loading with no alert, then the contact [AC-010]` | yes |
| NFR-006 | review: single `role="alert"` in `ErrorAlert.tsx`; `.module.css` has colour, `margin: 1rem 0`, `.alert p { margin: 0 }`; spec 004 list/form alert tests unchanged and green | yes (owner's visual check pending, NFR-008) |

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Blocking | test-writer, then implementer | web/src/features/contacts/ContactDetailPage.tsx:22 | The error branch is `if (!contact.data)`, but plan "Rendering rules", detail page rule 3, is `contact.isError`, ahead of rule 4. The difference shows up when a contact has loaded and a later refetch fails. TanStack Query keeps refetching by default (`refetchOnWindowFocus`/`refetchOnReconnect`, `staleTime` 0). After the failure, `isError` is true, `isFetching` is false and `data` is still set, so the code falls through and keeps showing the stale contact with no alert. AC-009 says that on an unexpected failure the system "SHALL NOT show contact details". The plan also chose "error wins over data" for the detail page on purpose: only the edit page gets the keep-what's-loaded exception (AC-049, edit rule 1). The spec 004 list page has the same order (`isError ?` before data). It also misfires the other way. A query that is paused offline (`fetchStatus: 'paused'`: pending, not fetching, no error) shows "Couldn't load this contact." before any request has failed. No test pins either case, so the deviation went unnoticed. | Test-writer: add `shows the error alert in place of a loaded contact when a refetch fails [AC-009]`. Serve the contact and await the heading. Then `server.use(...problemJson(500))` and trigger a refetch, e.g. `await act(() => queryClient.invalidateQueries({ queryKey: ['contacts', 'detail', id] }))` using the `queryClient` returned by `renderWithProviders`. Assert the alert shows with `Couldn't load this contact.` and `Try again`, and that the contact heading, Edit link and Delete button are gone. It fails against the current code. Implementer: follow the plan, `if (contact.isError) return <ErrorAlert>…` then `if (!contact.data) return null` (or the loading status) for the paused/pending-not-fetching case. All existing tests must stay green. |

**Notes:**
- Security: no new input paths. The id stays encoded (now pinned by a test). Error text is fixed copy, with no server detail or PII rendered. No new dependency.
- `ContactNotFound` returns a fragment (`h1` + `Link`) inside the shell's `main`, and edit (T-07/AC-038) can reuse it. Fine.
- Should-fix/Nits: none beyond finding 1.

### T-05 re-review (fix cycle 1): 2026-12-07: APPROVE

**Checks:** `FRONTEND_TEST_CMD` pass, 363/363 (17 files) · web lint pass · `TYPECHECK_CMD` pass. Backend untouched, not rerun.

**Finding 1: resolved.** `ContactDetailPage.tsx` now follows plan rules 1 to 4 in order: `isNotFound` → `ContactNotFound`; then `isFetching && (!data || isError)` → loading; then `contact.isError` → ErrorAlert with Try again; then `!contact.data` → `null`, which covers the paused/pending-not-fetching state without a false alert; then the contact. The new test `shows the error alert in place of a loaded contact when a refetch fails [AC-009]` loads the contact, switches the handler to a 500 and invalidates the detail query inside `act`. It then asserts the alert text, Try again, and that the heading, Edit link and Delete button are gone. The orchestrator confirmed it failed against the old code for the right reason ("Unable to find role=alert"). The only line removed from the test file is the `@testing-library/react` import, which gained `act`. All other changes add lines, and no spec 004 tests were touched. `role="alert"` still appears only in `ErrorAlert.tsx`.

**AC coverage update:** the "AC-009 (refetch of a loaded contact fails)" row is now covered by that test. No new findings.

## T-06: 2026-12-07: APPROVE

**Scope reviewed:** uncommitted working tree on `feat/005-web-contact-detail-edit-delete` against 1d42114: `web/src/features/contacts/ContactsTable.tsx` (Name cell is a `Link`), `ContactsPage.test.tsx` (+1 test, AC-001), `ContactDetailPage.test.tsx` (+1 test, AC-003, `contactsPage` import), `NewContactPage.test.tsx` (1 line, see below), tasks.md `[~]`. `.vscode/` is still untracked and not part of this task.

**Checks:** `FRONTEND_TEST_CMD` pass, 365/365 (17 files) · web lint (oxlint) pass, no output · `TYPECHECK_CMD` (`tsc -b`) pass. No backend files changed; not rerun (orchestrator is running the full `TEST_CMD`/`LINT_CMD`).

**Spec 004 test edit outside the plan whitelist (owner-approved):**
- `git diff` of `NewContactPage.test.tsx` is exactly one hunk, one line, at line 334 inside `shows the loading state, not a stale table, while the second GET is held, then the new row [AC-046]` (spec 004 AC-046):
  `findByText(/Lovelace/, { selector: 'td' })` → `findByRole('cell', { name: /Lovelace/ })`. No other spec 004 test file changed (`git diff --stat`).
- Cause: AC-001 moves the name text into an `<a>` inside the `<td>`, so the `td` no longer owns the text node and the `selector: 'td'` match fails. That's a direct consequence of AC-001, not a behavior regression.
- **Owner approval:** the implementer reported BLOCKED on this. The owner explicitly approved this exact one-line change on 2026-12-07 in the build session, as a consequence of AC-001. It is not in plan.md "Spec 004 test changes" items 1 to 7, so this entry is the trace record. The FINAL check "spec 004 test edits are exactly the plan's items 1 to 7" should count this line as an approved addition.
- **Strength: same.** Both queries require exactly one table cell (`td`, role `cell`) whose content matches `/Lovelace/`, and both throw on zero or multiple matches. The cell's accessible name comes from its content, so the link text counts. The new query is closer to how a user perceives the row. No assertion was removed or loosened. Plan item 4 has T-07 rewrite this whole test against AC-053 anyway.

**Other checks the orchestrator asked for:**
- Spec 004 table tests (`shows name, email, company and phone as returned in each cell [AC-006]`, `shows empty cells and a first-name-only Name for null values [AC-006]`, column order/headers) are unchanged and green. Cell `textContent` still reads `Ada Lovelace` / `Cher` because the link is the cell's only child.
- History push: `<Link>` has no `replace`, so it pushes. The AC-003 test starts the `MemoryRouter` with one entry. With `replace`, `navigate(-1)` would have nowhere to go, the address would stay `/contacts/{id}`, and the test would fail. So the test does pin the push.
- Id encoding: `encodeURIComponent(c.id)` matches the plan's encoding rule. The detail route reads the id through `useParams` (decoded) and re-encodes it for the API (pinned in T-04/T-05). API ids are GUIDs, so encoding is a no-op in practice. No test covers the encoding in the link (see Nit 1).

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-001 | `ContactsPage.test.tsx`: `shows each Name as a link to the contact named by its display name [AC-001]` | yes. It scopes to each row's first cell, gets the link by exact accessible name (`Ada Lovelace`, and `Cher` for first-name-only), and checks `href` `/contacts/{id}` |
| AC-003 | `ContactDetailPage.test.tsx`: `opens the detail page from a list name and Back restores the search and page [AC-003]` | yes. Starts at `?search=ada&page=2`, clicks the link, sees the detail heading and pathname, then `goBack()`. Checks exact `search`, the search box value `ada`, and `Page 2 of 3` |

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Nit | test-writer | web/src/features/contacts/ContactsPage.test.tsx (AC-001 test) | `encodeURIComponent` in the link `to` has no test. Fixture ids are GUIDs, so removing it would leave every test green. It's defensive only, since real ids are GUIDs. | Optional: add a row with id `a?b` and assert `href` `/contacts/a%3Fb`. Not required. |

**Notes:**
- Security: no new input paths. The id is encoded into the path, and link text is React-escaped display text.
- No extra behavior beyond AC-001/AC-003, and no new dependency (`react-router` already in use).

## T-07: 2026-12-07: APPROVE

**Scope reviewed:** uncommitted working tree on `feat/005-web-contact-detail-edit-delete` against ce21532: `web/src/features/contacts/NewContactPage.tsx` (3 lines), `NewContactPage.test.tsx` (spec 004 rewrites), tasks.md `[~]`. `.vscode/` is still untracked and not part of this task.

**Checks:** `FRONTEND_TEST_CMD` pass, 365/365 (17 files) · web lint (oxlint) pass · `TYPECHECK_CMD` (`tsc -b`) pass. No backend files changed; not rerun (orchestrator is running the full `TEST_CMD`/`LINT_CMD`).

**Spec 004 test edits vs. the whitelist (plan items 4 and 5):** I checked `git diff` of `NewContactPage.test.tsx` hunk by hunk. No other test file changed (`git diff --stat`).
- Item 4: the five tests are rewritten under the names given in T-07: full-name → `navigates to the new contact's page, replacing the create page, and announces it by full name [AC-052]`; first-name-only, no-notice-before-create, and POST-held → AC-052; loading/stale → `fetches the list again after a create, showing loading rather than a stale table [AC-053]`. The describe titles change to match. The AC-053 test keeps T-06's owner-approved `findByRole('cell', { name: /Lovelace/ })`. It drops the old "created" notice assertion, which belonged to the list landing that AC-052 replaces, and AC-052 tests cover the notice now. It adds a `main`-scoped `Loading contacts…` status check (stronger).
- Item 5: the AC-044 retry-success test changes only the expected `pathname` to `/contacts/${NEW_ID}` and adds the `serveContact` registration. Its alert, POST-count and notice assertions are unchanged.
- Test-side helpers: `renderAt` drops the unused `ui` param (closes the T-03 leftover). `findConfirmation` now looks only inside the `Notifications` region. Before, any ancestor with `[role="status"]` counted, so this is stricter. New helpers: `NEW_ID` (equal to the id from the default and `holdCreate` handlers), `serveCreated`, `notifications()`, and the `serveContact` import. Nothing else in the file changed, and no assertion was weakened.
- Spec 004 AC-047 Cancel tests are in `NewContactPage.validation.test.tsx` (lines 255, 268, 282), which is untouched. They pass.

**Production change vs. plan:** `navigate(`/contacts/${encodeURIComponent(created.id)}`, { replace: true, state: noticeState(createdNotice(contactDisplayName(created))) })` matches AC-052 and the plan's encoding and notice rules. The cache row "Create succeeds (hook onSuccess, unchanged) → `removeQueries(contactKeys.all)`, then navigate" is followed. The hook-level `onSuccess` runs before the per-call one, so the removal happens before navigation.
- **Detail queries removed too.** The removal can't cause a double fetch or a flash on the new page. It runs synchronously before `navigate`, while only the create page is mounted, and the create page observes no contact query. `['contacts', 'detail', NEW_ID]` doesn't exist yet. The detail page then mounts with no cache, shows `Loading contact…` once (rule 2), and sends one GET. The only other effect is that a detail entry left from an earlier visit gets dropped. That costs at most a loading state on a later revisit, which is correct for a just-changed dataset and is what the plan accepts.
- **AC-053 test is not vacuous.** The test `QueryClient` keeps the default `gcTime` (5 min), so without `removeQueries` the `[Babbage]` page would still be cached. `ContactsPage` shows data while `isFetching && data`, so the table would render and the "no table" / "no Babbage" assertions would fail.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-052 (destination, replace, full-name notice) | `navigates to the new contact's page, replacing the create page, and announces it by full name [AC-052]` | yes. Notice inside the `Notifications` region, exact pathname, detail heading, then `goBack()` returns to `/contacts?search=zed&page=2`. A push would land on `/contacts/new`, so this pins `replace` |
| AC-052 (display name, first name only) | `names a first-name-only contact by first name alone [AC-052]` | yes for the name. The destination is not asserted (Nit 1) |
| AC-052 (no notice early) | `shows no created notice before any create [AC-052]`; `stays on the create page and shows no confirmation while the POST is held [AC-052]` | yes. The empty-region check is a guard (it passed at RED, as expected). The held test checks pathname `/contacts/new` and an empty region before release, then the notice and the detail pathname after |
| AC-053 | `fetches the list again after a create, showing loading rather than a stale table [AC-053]` | yes. Two list GETs, loading in `main`, no table, no stale row, then both rows |

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Nit | test-writer | web/src/features/contacts/NewContactPage.test.tsx (Cher test, ~line 298) | It asserts only the notice text, so it passed at RED against the old list landing. It matches the T-07 task text, and the full-name, held and AC-044 tests all pin the `/contacts/${NEW_ID}` destination, so AC-052 is covered. The test just doesn't prove much about AC-052 on its own. | Optional: add `expect(getLocation().pathname).toBe(`/contacts/${NEW_ID}`)` (and/or the `Cher` heading). |
| 2 | Nit | test-writer | NewContactPage.tsx:27 | `encodeURIComponent(created.id)` has no test (ids are GUIDs). Same as T-06 Nit 1. | Optional; defer with T-06 Nit 1. |

**Notes:**
- Security: no new input paths. The id comes from the API response and is encoded into the path, and the notice is React-escaped text.
- No extra behavior beyond AC-052/AC-053, and no new dependency.

## T-08: 2026-12-07: APPROVE

**Scope reviewed:** the uncommitted working tree on `feat/005-web-contact-detail-edit-delete` against 8877931. New: `web/src/features/todos/` (`todoText.ts`, `useTodos.ts`, `TodoItem.tsx`, `ContactTodosSection.tsx`, `ContactTodosSection.module.css`, `todoText.test.ts`, `ContactTodosSection.test.tsx`). Modified: `web/src/features/contacts/ContactDetailPage.tsx` (+4 lines), `ContactDetailPage.test.tsx` (1 line), and tasks.md (`[~]`). `.vscode/` is still untracked and is not part of this task.

**Checks:** `FRONTEND_TEST_CMD` passes, 378/378 (19 files). I reran the two affected files 6 more times: 21/21 every time. Web lint (oxlint) passes, `TYPECHECK_CMD` (`tsc -b`) passes, and Prettier `--check` on the changed files is clean. No backend files changed, so I didn't rerun the backend suite (the orchestrator is running the full `TEST_CMD`/`LINT_CMD`).

**Owner-approved test edit (2026-12-07, this session), recorded for FINAL as an addition to the allowed test edits:** in `ContactDetailPage.test.tsx`, the test `keeps an id that needs encoding encoded in the request path [AC-002]` (T-05, spec 005) changes its filter from `r.url.pathname.startsWith('/api/contacts/')` to `r.url.pathname === '/api/contacts/a%3Fb'`. The reason: the to-dos GET that AC-012 requires, `/api/contacts/a%3Fb/todos`, also matched the old prefix. `git diff` shows that one line and nothing else in the file. **Strength:** it is still a real test. If the id were sent unencoded, the request would go to pathname `/api/contacts/a` with search `?b`. If it were double-encoded, it would go to `/api/contacts/a%253Fb`. Either way nothing matches the filter, so `toHaveLength(1)` fails. A duplicate GET of the encoded contact is still caught. The `toBe('/api/contacts/a%3Fb')` assertion after it is now redundant, but it does no harm. The only thing the old filter caught that the new one doesn't is an extra GET to a *different* `/api/contacts/...` path, and AC-002 doesn't need that.

**Production change vs. plan:**
- `useContactTodos(contactId, { enabled })` matches the plan's signature. It uses `todoKeys.byContact(id)` = `['todos', 'contact', id]` and `todoKeys.all` = `['todos']`, passes TanStack's `signal`, and requests `/api/contacts/${encodeURIComponent(id)}/todos?page=1&pageSize=100`. There is no `status` param, and `CONTACT_TODOS_PAGE_SIZE = 100` is exported as the plan says.
- The page calls `useContactTodos(id, { enabled: contact.data !== undefined })` before the early returns, which the Rules of Hooks require. That also matches "enabled once the contact has loaded". Keeping `todos` at page level is what T-09 page rule 1 (`isNotFound(contact.error) || isNotFound(todos.error)` → `ContactNotFound`) needs, so this design supports T-09 without restructuring.
- **`contactId` left out of `ContactTodosSection` props (point 3):** acceptable. Nothing in T-08 uses it, and a prop that nothing reads would be dead code. The plan's prop list is the end state. T-11 (`AddTodoForm`/`useCreateTodo`) and T-13 (`TodoItem`'s `useSetTodoDone(contactId)`) will add it when they first need it. This is not a finding. When T-11 adds it, the reviewer should check that it's the route `id` (the same one the hooks use), not `contact.data.id`.
- **Due date is never passed to `Date`:** `dueText` is `` `Due ${dueDate}` `` or `null`, and `grep` finds no `Date` anywhere in `features/todos/`. The comment cites ADR-0007.
- **`TodoItem`:** a `<label>` wraps the checkbox and the title, so the checkbox is named by the title only (the test's exact-name `getByRole` confirms this). The due text is a sibling `<span>`. `checked={todo.isDone}` is `readOnly` with no `onChange`, so React keeps the controlled value. Done items get `styles.done` (line-through and opacity on the label). This is by inspection only, because tests run with `css: false`.
- `aria-label="To-dos"` on the `<ul>` is in the plan's UI table, so it isn't a test-only attribute. `todoCountText` follows the plan's rule exactly.

**AC-019 time-zone guard (point 2).** The inline `declare const process: { env: Record<string, string | undefined> }` is acceptable. It is local to one test file, typecheck passes, and it avoids adding `@types/node`, which would need a plan/ADR entry. If a second test file needs it, move it to `web/src/test/`. **Is the guard meaningful?** I checked by mutating a scratch copy of `web/` (the repo was not touched; this machine's zone is EST):
- `dueText` using `new Date(dueDate)` and local getters (`getFullYear/getMonth/getDate`) fails the AC-013 test and the **Pago_Pago** case.
- `dueText` using `new Date(y, m - 1, d).toISOString().slice(0, 10)` fails **only the Kiritimati case**. AC-013 and Pago_Pago pass. So the east-of-UTC row catches a shift that no other test catches here.
- A `toLocaleDateString()` version fails AC-013 already, because of the format.
- A plain `node` probe confirms that a runtime `process.env.TZ` change takes effect on the main thread of a process. It does **not** take effect inside a `worker_threads` worker. Under `--pool=threads`, the Kiritimati case could no longer tell zones apart: it failed for both mutations here only because EST is west of UTC, and in a UTC environment the second mutation would pass. Vitest's default pool (`forks`, child processes) makes the guard work, and `vite.config.ts` sets no pool. Vitest's own output now suggests `pool: 'vmThreads'` for speed, and following that advice would quietly make the guard meaningless. See Nit 2.

**Request shape (point 4):** the AC-012 test filters by exact pathname, checks there is exactly one GET, and checks `page=1`, `pageSize=100` and `has('status') === false`. The contact id here is a GUID, so encoding of the to-dos path isn't tested (Nit 3).

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-012 | `shows a To-dos heading and sends one to-dos GET with page=1, pageSize=100 and no status [AC-012]` | yes, see Nit 1 on when it counts |
| AC-013 | `lists to-dos in the order returned with checkboxes named by title and due text [AC-013]`; `todoText.test.ts` `dueText` x2 | yes. The order (Zebra, Send invoice, Call back) is not alphabetical, so a sort would fail. Checked state is tested both ways. `Due` is present and absent per item |
| AC-014 | `shows 3 to-dos…`, `shows 1 to-do…`, `shows Showing 2 of 150 to-dos.…` (also asserts no `2 to-dos`); `todoCountText` table (3/3, 1/1, 0/0, 100/150) | yes |
| AC-019 | `shows the due date strings unchanged under TZ %s [AC-019]` x2 | yes. Mutation-checked above (under the default forks pool) |

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Nit | test-writer | web/src/features/todos/ContactTodosSection.test.tsx:22-25 | The test counts to-dos GETs right after the `To-dos` heading appears. The heading renders before the to-dos query is even enabled, so the count runs early. It passed in 7 runs, but it depends on the GET having started by then. It also can't see a second GET sent after the first response. | Wait for the outcome first, e.g. `await screen.findByText('1 to-do')` (or the list), then count the GETs. |
| 2 | Nit | test-writer | web/src/features/todos/ContactTodosSection.test.tsx:91-96 / web/vite.config.ts | The AC-019 guard works only because Vitest runs files in child processes (default `forks`). Under `threads`/`vmThreads`, a runtime `TZ` change does nothing, and the Kiritimati row stops telling zones apart. Vitest's output now suggests `vmThreads`. | Add a short comment at the `it.each` saying it needs the forks pool. Optionally assert the zone took effect: `new Date(Date.UTC(2026, 2, 1)).getUTCDate() !== new Date(Date.UTC(2026, 2, 1)).getDate()` fits Pago_Pago; or check `Intl.DateTimeFormat().resolvedOptions().timeZone === zone`. The documenter should include this in the conventions TZ-technique entry. |
| 3 | Nit | test-writer | web/src/features/todos/useTodos.ts:22 | `encodeURIComponent(contactId)` in the to-dos path has no test. The edited AC-002 test uses id `a%3Fb` but filters out the to-dos GET. Same kind of gap as T-06/T-07 Nit. | Optional: in the AC-002 test, also assert that a GET to `/api/contacts/a%3Fb/todos` was recorded. That would need another owner-approved edit, so defer it with the earlier encoding Nits. |

**Notes:**
- Security: no new input paths. To-do titles and due strings render as React-escaped text, and the contact id is encoded into the request path.
- No behavior beyond the four ACs and no new dependency. Loading, empty and error states for the section are left to T-09 as planned. For now the section shows only the heading until data arrives.

## T-09: 2026-12-07: APPROVE

**Scope reviewed:** the uncommitted working tree on `feat/005-web-contact-detail-edit-delete` against da0e3f8: `web/src/features/todos/ContactTodosSection.tsx` (new internal `TodosBody`), `web/src/features/contacts/ContactDetailPage.tsx` (1 line, page rule 1), `web/src/features/todos/ContactTodosSection.test.tsx` (+7 tests; the only removed line is the `@testing-library/react` import, which gained `act`), and tasks.md (`[~]`). `.vscode/` is still untracked and is not part of this task.

**Checks:** `FRONTEND_TEST_CMD` passes, 385/385 (19 files). Web lint (oxlint) passes, `TYPECHECK_CMD` passes, and Prettier `--check` on the three changed files is clean. No backend files changed, so I didn't rerun the backend suite (the orchestrator is running the full `TEST_CMD`/`LINT_CMD`).

**Rendering order vs. plan:** page rule 1 now reads exactly `isNotFound(contact.error) || isNotFound(todos.error)`, and it comes before the loading check. The section follows the plan's to-dos rules in order: 1 loading `todos.isFetching && (!todos.data || todos.isError)`, 2 `todos.isError` → `ErrorAlert` `Couldn't load to-dos.` + `Try again` → `refetch()`, 3 empty → text only, then the count and list. The extra `if (!page) return null` handles the paused (offline) or idle state without a false alert or loading message, the same way the page does. The error branch uses `isError`, not `!data`, so the T-05 problem doesn't come back. The new loaded-then-refetch-fails test pins this, and mutating the branch to `!page` fails it.

**Orchestrator's points:**
- **Background refetch of a loaded list:** `isFetching` is true, `data` is set and `isError` is false, so the items stay and "Loading to-dos…" doesn't flash.
- **Real-app retry (T-02, 5xx and network retried once, 4xx final):**
  - First load: TanStack keeps `status: 'pending'` during the retry, so "Loading to-dos…" stays until the final failure, then the alert shows.
  - Loaded list whose refetch fails: the items stay during the retry, then the alert replaces them.
  - 404: not retried, so Contact not found shows on the first response.
  - The tests' `retry: false` reaches the same end states. Only the retry window is skipped, and nothing behaves differently there.
- **To-dos 404 on first load:** the contact shows with "Loading to-dos…" until the 404 arrives (AC-015 requires that), then Contact not found replaces it. The to-dos alert never shows, because rule 1 runs before the section renders. **After** that, see Should-fix 2.
- **Exactly one `status` in `main` while the GET is held:** `within(main).getByRole('status')` would throw if a second one were present, and the contact's own status is gone by then. Covered by the AC-015 test and the Try again test.
- **Empty state:** renders only the text. The test asserts there is no `To-dos` list, no `N to-do(s)` or `Showing` text, no loading and no alert.

**Mutation checks** (scratch copy of `web/` with `node_modules` symlinked, deleted afterwards; the repo was not touched):
| Mutation | Result |
|---|---|
| Loading predicate → `!page` | 3 AC-017 tests fail |
| Error branch → `if (!page)` | refetch-fails test fails |
| Drop `isNotFound(todos.error)` | (by inspection) AC-018 test would get the alert, not the heading |
| Loading predicate → `isFetching && !page` (drop `\|\| isError`) | **all 14 pass**, see Should-fix 1 |
| Loading predicate → `isPending` | **all 14 pass**, same gap |

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-015 | `shows Loading to-dos… as a status in main while the to-dos GET is held, with the contact still shown [AC-015]`; loading half of `repeats the to-dos GET on Try again… [AC-017]` | yes for a first load and for Try again after a first-load failure. The Try again case after a loaded list failed is not covered (Should-fix 1) |
| AC-016 | `shows No to-dos for this contact yet. with no list and no count for an empty page [AC-016]` | yes |
| AC-017 | `shows the to-dos alert with Try again and keeps the contact after %s [AC-017]` (500, network); `repeats the to-dos GET on Try again, shows loading while held, then the items [AC-017]` (exactly 2 GETs); `shows the to-dos alert in place of a loaded list when a refetch fails [AC-017]` | yes |
| AC-018 | `shows Contact not found, and nothing of the contact, when the to-dos GET is a 404 [AC-018]` | yes for the settled state (Should-fix 2 covers a later refetch) |

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | test-writer | web/src/features/todos/ContactTodosSection.test.tsx (after the refetch-fails test) | No test needs the `\|\| todos.isError` half of loading rule 1. TanStack v5 resets a query with no data to `pending` with `error: null` when it refetches, so in every tested Try again the `!data` half already holds. The clause matters only when a list loaded, a refetch failed, and the user clicks Try again: `data` is still set and `isError` stays true while fetching. Without the clause, the alert and Try again stay on screen during the request, which goes against AC-015. Both mutations above survive. The code is correct, so this is only a guard. | Extend the refetch-fails test, or add one: after the alert, hold the next GET with `deferred()`, click Try again, then assert `within(main).getByRole('status')` has `Loading to-dos…`, there's no `alert`, and the list is gone. Release the GET and assert the items return. |
| 2 | Should-fix | implementer (possibly planner) | web/src/features/contacts/ContactDetailPage.tsx:17 / web/src/features/todos/useTodos.ts | Once a to-dos 404 has shown Contact not found, any later refetch of the to-dos query brings the deleted contact back on screen until a 404 arrives again. The query has no data, so TanStack resets it to `pending`/`error: null`, and `isNotFound(todos.error)` turns false. The contact query still holds data, so the page renders the deleted contact's heading, details, Edit, Delete and "Loading to-dos…". `refetchOnWindowFocus`/`refetchOnReconnect` trigger that refetch, because a query without data is always stale. **Probe** (scratch test: to-dos 404 → not found → `refetchQueries(['todos'])` with the second 404 held): the `Ada Lovelace` heading and "Loading to-dos…" are present and `Contact not found` is absent while the request is held. The flash usually ends quickly, because the contact's own focus refetch also 404s and then `contact.error` holds. It still briefly breaks AC-018 and the plan's intent for rule 1 ("a to-dos 404 replaces a loaded contact"). The contact-404 path does the same thing (a "Loading contact…" flash), but it shows no stale details. Not Blocking: the code follows plan rule 1 literally, and the settled state is correct. | Options: (a) `useContactTodos` sets `refetchOnWindowFocus`/`refetchOnReconnect` to `(q) => !isNotFound(q.state.error)`, plus the same for `useContact`. That doesn't cover explicit invalidations such as T-11's add-success invalidate, but the page will be gone by then. (b) Remove the contact queries when a 404 is seen. Either is a small plan amendment, so the orchestrator should decide whether to fix it now or log it for FINAL. A test would `refetchQueries` the to-dos key after not found, hold the 404, and assert the contact heading stays absent. |

**Notes:**
- Security: no new input paths. The alert copy is fixed text with no server detail.
- No behavior beyond the four ACs, and no new dependency. `role="alert"` still comes only from `ErrorAlert`.
- Nit (not listed above): the `Loading to-dos…` `<p>` has no class, while the page's `Loading contact…` uses `styles.message`. That's fine unless NFR-008's visual check objects.

## T-10: 2026-12-07: APPROVE

**Scope reviewed:** the uncommitted working tree on `feat/005-web-contact-detail-edit-delete` against 7494440. New: `web/src/features/todos/todoFormRules.ts` (+ `.test.ts`), `AddTodoForm.tsx` (+ `.module.css`), `ContactTodosSection.add.test.tsx`. Modified: `ContactTodosSection.tsx`, `ContactDetailPage.tsx` (1 line), `lib/validationMessages.ts` (`INVALID_DATE`), tasks.md (`[~]`). No older test files changed. `.vscode/` is still untracked and isn't part of this task.

**Checks:** `FRONTEND_TEST_CMD` passes, 423/423. Web lint (oxlint) passes with no warnings. `TYPECHECK_CMD` passes. `npm --prefix web run build` passes. No backend files changed, so I didn't rerun the backend suite (the orchestrator is running the full `TEST_CMD`/`LINT_CMD`).

**Rules (`todoFormRules.ts`):**
- `isValidDateOnly` uses arithmetic only, with no `Date`. It applies a strict `^(\d{4})-(\d{2})-(\d{2})$`, then year >= 1, month 1-12, and the day within the month. Leap years follow /4, not /100 unless /400: 2000-02-29 is accepted and 1900-02-29 rejected. 0000-01-01 is rejected and 9999-12-31 accepted. This matches the plan's contract exactly.
- In `validateTodoField('dueDate')`, `badInput` → `INVALID_DATE` is checked before the blank check, so an incomplete entry isn't dropped (Q5). Next, a trimmed blank is OK, and anything else must pass `isValidDateOnly(trimmed)`. Title is trimmed: blank → `Required.`, and more than 200 → `maxLengthMessage(200)`. `INVALID_DATE` is added to the shared message source with the ADR-0006 text.

**Form (`AddTodoForm.tsx`):** it follows the spec 004 `ContactForm` pattern line for line:
- `noValidate` and no `required`/`maxlength`. Title has `aria-required` and an `aria-hidden` `*`.
- Error ids are `todo-{field}-error`, with `aria-invalid`/`aria-describedby` only while an error shows.
- `hasFailedSubmit` gates revalidation as fields change.
- Focus uses a fresh `focusRequest` object and moves in an effect after the error render.
- `badInput` is read from the date input's ref at submit (AC-020 to AC-023 and the client-side half of AC-030).
- `handleSubmit` never POSTs, and no mutation hook is imported. The form sits in the section outside `TodosBody`, so it shows in all four to-dos states, and it isn't rendered on the not-found, contact-loading or contact-error screens.

**`badInput` and NFR-008:** jsdom can't set `validity.badInput`, so the form's wiring is unproven by automated tests. Mutating `badInput()` to `return false` passes every test. The rule's branch is unit-tested and its mutant is killed. NFR-008 explicitly lists "confirm that a partly entered due date is rejected with the YYYY-MM-DD message rather than dropped (AC-023, Q5)", and spec Q5 records the same split. Covered as planned. The same manual step also implicitly checks `noValidate`: without it, a real browser shows its own bubble for a partial date and the app's message never appears. jsdom can't detect `noValidate` being dropped either (mutant survives).

**`contactId={contact.data.id}`:** see Should-fix 1.

**Mutation checks** (scratch copy of `web/` with `node_modules` symlinked, then deleted; the repo wasn't touched). Each mutant was run against `todoFormRules.test.ts` and `ContactTodosSection.add.test.tsx`:
| Mutation | Result |
|---|---|
| `year >= 1` → `>= 0` | killed |
| leap rule drops `\|\| year % 400 === 0` / drops the /100 clause | killed / killed |
| `month <= 12` → `<= 13` | killed |
| drop `$` anchor | killed |
| drop `badInput` branch in the rule | killed |
| no trim | killed |
| `> TODO_TITLE_MAX` → `>=` | killed |
| always revalidate on change (ignore `hasFailedSubmit`) | killed |
| drop `setFocusRequest` | killed |
| drop `aria-describedby` | killed |
| `aria-required` → `required` attribute | killed |
| **`day >= 1` → `day >= 0`** | **survives** (Should-fix 2) |
| **30-day months `[4, 6, 9, 11]` → `[4]`** | **survives** (Should-fix 2) |
| **drop `^` anchor** | **survives** (Should-fix 2) |
| `badInput()` → `false` in the form | survives, expected (jsdom; NFR-008) |
| drop `noValidate` | survives, expected (jsdom; by inspection + NFR-008) |
| pass `badInput` to the title check too | equivalent mutant (title returns before reading it) |

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-020 | `shows the Add a to-do form while the to-dos are loading / when the to-dos failed to load / when the contact has no to-dos / when the contact has to-dos [AC-020]` (form name, textbox `Title` `toBeRequired` without `required`/`maxlength`, `Due date` `type="date"`, `Add to-do` button) | yes |
| AC-021 | `shows Required. as Title's description with aria-invalid and sends no POST for a %s title [AC-021, AC-030]` (empty, spaces); rules `rejects a %s title as Required.` | yes |
| AC-022 | `shows the max-length message and sends no POST for 201 characters [AC-022]`; rules: 200, 200 with spaces, 201 (with and without spaces) | yes. The page-level "exactly 200 is sent" needs a POST, so it's T-11's job |
| AC-023 | rules `isValidDateOnly accepts/rejects …`, `validateTodoForm: due date` (badInput, 2026-02-30, both errors) | yes for the plan's list. Gaps in Should-fix 2. Partial entry: NFR-008 manual check (Q5) |
| AC-030 (client) | the AC-021 tests (aria-invalid + description); `moves focus to Title after a submit blocked by a Title error`; `removes the Title error and aria-invalid when typing after a failed submit…`; `shows no error while typing before the first submit` | yes. Focus on Due date is deferred to T-12 (server error), as tasks.md says |

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | implementer | web/src/features/contacts/ContactDetailPage.tsx:43, web/src/features/todos/ContactTodosSection.tsx:10 | `contactId={contact.data.id}` is passed, but the section never reads it, so for T-10 it's a dead prop. That goes against the T-08 note: add props when first needed. It's also the wrong source for T-11. The to-dos query is keyed by the **route** `id` (`useContactTodos(id)` → `['todos','contact', id]`). The API route `{id:guid}` uses `Guid.TryParse`, so `/contacts/<UPPERCASE>` or a no-hyphen/braced GUID loads the contact, and the API returns the canonical lowercase `id`. If T-11 invalidates `todoKeys.byContact(contact.data.id)`, the key won't match, and the new to-do won't appear (AC-026) on such URLs. The POST body is fine either way, because the backend `Guid.TryParse`s `contactId` (TodoInput.cs). | Pass the route id: `contactId={id}`. Or drop the prop until T-11 and add it there as `{id}`. **T-11 reviewer:** check that the invalidation key and `useContactTodos` use the same string. T-11's test-writer could add a case that visits the contact with an uppercased GUID and asserts the added to-do appears. |
| 2 | Should-fix | test-writer | web/src/features/todos/todoFormRules.test.ts:42-55 | Three wrong implementations of `isValidDateOnly` pass every test: accepting day `00`, treating only April as a 30-day month, and dropping the `^` anchor. With the `^` dropped, `12026-03-01` and `x2026-03-01` are accepted. The code is correct, so these tests are guards, not bug reports. The plan's case list just doesn't cover them. | Add these to the `rejects %j` table: `2026-03-00`, `2026-06-31`, `2026-09-31`, `2026-11-31`, `12026-03-01`, `x2026-03-01`. Optionally add `2026-01-31`/`2026-12-31` to the accepts table. |
| 3 | Should-fix | implementer (or planner to amend) | web/src/features/todos/ContactTodosSection.tsx:16 | The plan's "To-dos section" rule says "the add form shows **below** it in every state". The form renders directly under the `To-dos` heading, **above** the loading/alert/empty/list body. No AC fixes the order, and putting the form first is arguably better with up to 100 items. Still, it's an unrecorded departure from the approved plan, and it changes reading and tab order. That affects T-11 (notice placement, focus after add) and the NFR-008 screen-reader check. | Either move `<AddTodoForm />` after `<TodosBody />`, or have the plan amended to say "above the list" so FINAL and the docs match the code. |
| 4 | Nit | — | web/src/features/todos/AddTodoForm.module.css:20 | `.required` repeats the error colour `#b3261e`, which also appears in `ContactForm.module.css` and `FieldError.module.css`. | Optional: share it when NFR-006's shared error style is extracted. |

**Notes:**
- Security: no new network path, and no `dangerouslySetInnerHTML`. Messages are fixed constants. Nothing is logged.
- No behavior beyond the in-scope ACs, and no new dependency.
- After a client-valid submit, `hasFailedSubmit` stays `true`, so fields keep revalidating as they change. That matches `ContactForm` and the plan ("after the first failed submit"). T-11 resets it on 201.
- If the Due date error came from `badInput` and the owner then clears the partial entry, the value stays `''`, so no `change` fires and the error stays until the next submit. That's acceptable: AC-030 only requires removal once the field "satisfies its rules" through an edit the browser reports.

## T-11: 2026-12-07: APPROVE

**Checks:** `npm --prefix web test`: 438 passed (438) · lint (oxlint): pass · typecheck (`tsc -b`): pass · `prettier --check src`: one warning, in `features/contacts/ContactDetails.tsx` (pre-existing from T-04, not touched here; Nit 4). The backend wasn't touched and its suite wasn't re-run.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-024 | `sends one POST with the trimmed title, due date and this contact id [AC-024]`; `sends dueDate null when only a title is entered [AC-024]`; `toCreateTodoRequest` unit tests (trim, `notes: null`, blank and spaces-only due date → `null`) | yes. The exact body is asserted with `toEqual`, and "one" is pinned by `toHaveLength(1)` |
| AC-025 | `shows a disabled Adding… button and sends no second POST on a second click or Enter [AC-025]` | yes. The POST is held by a `deferred`. Second click and Enter in Title are both tried, and the count is re-checked after release |
| AC-026 | `clears the form, focuses Title, announces the returned title, refetches and lists the new item [AC-026]` (the 201 returns `CALL BACK` for typed `Call back`; it asserts exactly one to-dos GET after the POST, the item in the list, empty fields, focus, no `aria-invalid`/alert, and `Add to-do` enabled); `lists the new item when the route holds an uppercase GUID and the API returns the lowercase id [AC-026]` | yes |
| AC-020 (order guard, owner request) | `places the Add a to-do form before the to-dos list [AC-020]` | yes. It pins the 2026-12-07 plan amendment |

**Mutation checks** (scratch copy of `web/` with `node_modules` symlinked, then deleted; the repo wasn't touched):
| Mutation | Result |
|---|---|
| drop `disabled={createTodo.isPending}` | killed (AC-025) |
| drop `setFocusRequest({ field: 'title' })` on success | killed (AC-026) |
| invalidate `todoKeys.byContact(created.contactId)` (API id) instead of the route id | killed by the uppercase-GUID test (no second GET on the uppercase path, so the item never appears) |
| drop `\|\| createTodo.isPending` from the submit guard | **survives** (Nit 2) |

**Probes** (scratch-only tests, deleted):
- **`useNoticeHere`:** from `/contacts/{id}?x=1` with an entry state of `Contact "A" created.`, after a successful add the location is the same pathname with `search` `?x=1` and the state `{ notice: 'To-do "Call back" added.' }`. The earlier created-notice is replaced, which is what we want. Going back afterwards doesn't land on a second copy of the page, so no history entry was added. Adding a second to-do with the same title gives a **new** `<p>` node in Notifications (new `location.key`, keyed per T-03), so a repeat is re-announced. Focus stays on Title after the navigation's re-render. `ContactDetailPage` isn't remounted (same route element, same `:id`), so the contact and to-dos queries aren't disturbed, and the T-05/T-09/T-21 branches are untouched. The hash isn't preserved, but the plan specifies `{ pathname, search }` and the detail page has no hash. AC-005 still holds by construction: any other navigation makes a location without the state.
- **Failed POST today (no onError until T-12):** a 500 leaves the button back at `Add to-do`, enabled, and the Title value is kept. Nothing crashes, and there's no unhandled rejection (`mutate` catches). The error isn't shown yet, which is T-12's scope (AC-029).
- **Refetch held after the 201:** the button stays `Adding…`, Title keeps its value, and the notice isn't shown until the to-dos GET answers. See Should-fix 1.

**Double-submit (AC-025):** in practice the protection is the disabled button. A disabled default button blocks a second click, and the HTML spec blocks implicit submission (Enter) when the form's default button is disabled. user-event follows the same rule, which is why the `isPending` guard in `handleSubmit` is never reached. React flushes discrete events synchronously, so a second click sees the re-rendered disabled button. The guard reads the render-time `isPending`, so it adds no protection within a single tick either. It's robust enough for the AC.

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | implementer | web/src/features/todos/useTodos.ts:35 | The hook-level `onSuccess` **returns** the `invalidateQueries` promise. TanStack v5 awaits that before the mutation settles, so after the 201 the button stays `Adding…` (disabled), and the per-call `onSuccess` (clear form, focus, notice) waits until the to-dos refetch finishes. I confirmed this with a probe that held the GET. With the production client, a failing GET adds a retry (1 s delay) before the success feedback appears. A hung GET keeps the form in `Adding…` with the typed values indefinitely, though the to-do was created. The owner may then reload and add it again, which creates a duplicate. AC-025 ties the adding state to the add request being in progress, and AC-026 ties the reset and notice to the 201. Both currently also depend on a second, unrelated request. | Don't await the refetch: `onSuccess: () => { void queryClient.invalidateQueries(...) }`. Add a comment saying the success UI must not wait on the list refetch. Optionally, the test-writer adds a case where the post-201 to-dos GET is held: the form is empty, the notice is shown, and `Add to-do` is enabled while the GET is pending. The item appears after release. If the owner prefers the current "notice and new item arrive together" behavior, record it in the plan instead. |
| 2 | Nit | implementer | web/src/features/todos/AddTodoForm.tsx:61 | `\|\| createTodo.isPending` is unreachable through the UI (see "Double-submit"), and no test needs it (mutant survives). It's production code without a failing test that demands it. | Either drop it, or keep it with a one-line comment saying it's defensive only. |
| 3 | Nit | implementer | web/src/features/todos/AddTodoForm.tsx:4-16 | There are two separate imports from `./todoFormRules` (lines 11 and 13), and the new imports are appended out of the file's grouping order. | Merge `toCreateTodoRequest` into the existing import block. |
| 4 | Nit | implementer | web/src/features/contacts/ContactDetails.tsx | `prettier --check` flags it. This is pre-existing from T-04 and not touched by T-11. | Run `scripts/format-file.sh` on it in a `chore(005)` or the next task that touches contacts. |
| 5 | Nit | test-writer | web/src/features/todos/ContactTodosSection.add.test.tsx:164 | In `serveTodosAround`, `contactId` is only used as the default for `getPath`. In the uppercase test the lowercase value passed is unused, which reads as if it mattered. | Optional: take just the path (`serveTodosAround(path, before, after)`). |

**Notes:**
- Invalidation and the POST body both use the route `id` (`ContactDetailPage.tsx:43` → `AddTodoForm` → `useCreateTodo(contactId)`). The body's `contactId` may therefore be uppercase or N-format on such URLs, which is fine because the backend `Guid.TryParse`s it. This resolves T-10 Should-fix 1.
- The notice uses `created.title` (the API's), as pinned by the different-case 201.
- T-10 Should-fix 2's extra `isValidDateOnly` rows are present in `todoFormRules.test.ts`.
- Security: no `dangerouslySetInnerHTML`. The notice text is rendered as a React text node, so a title containing markup is inert. Nothing is logged, and no new dependency was added.
- No behavior beyond AC-024 to AC-026. `onError` is correctly left for T-12.
- Only spec 005 test files changed, so there's no spec-004 whitelist concern.

## T-12: 2026-12-07: CHANGES_REQUESTED

**Checks:** `npm --prefix web test`: 461 passed (461) · lint (oxlint): pass · typecheck (`tsc -b`): pass · `prettier --check src/features/todos`: pass. The backend wasn't touched and its suite wasn't re-run. The working tree also has an untracked `.vscode/settings.json`, which isn't part of this task and shouldn't go into the T-12 commit.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-027 | unit: `puts title and dueDate messages under their fields verbatim`, `joins two messages…with a single space`, `puts a notes message…`, `puts an unknown key…`, `keeps other messages when a contactId key is also present`; component: `shows 400 title and dueDate messages verbatim under their fields, keeps values, focuses Title`, `shows a 400 notes message in an alert` | yes. The join separator mutant is killed |
| AC-028 | unit: `flags contactGone for a contactId key and shows its message nowhere`; component: `shows the contact-gone alert with a Go to contacts link and never the API message` (href `/contacts`, `document.body` text, no `aria-invalid`) | yes. The link-target mutant is killed |
| AC-029 | unit `it.each` (500, network, 400 without errors, plain `Error`, non-error); component `it.each` (500, `HttpResponse.error()`, `problemJson(400)`): alert text, values kept, button enabled | yes |
| AC-030 (server) | `…focuses Title`, `moves focus to Due date for a 400 on dueDate only…` (aria-invalid, accessible description, focus), `removes the server Title error when Title is edited, without a submit` | partly. Live revalidation after a server failure is missing (Blocking 1). Per-field clearing is untested (Should-fix 2) |
| AC-031 | `clears the previous server errors while the second attempt is held, then shows only the new error` (no field error, no `aria-invalid`, no alert while `Adding…`); `removes the generic alert and shows the notice when a retry succeeds after a 500` | yes for client-valid resubmits. A client-blocked resubmit is untested (Should-fix 3) |

**Mutation checks** (scratch copy of `web/` with `node_modules` symlinked; the repo wasn't touched):
| Mutation | Result |
|---|---|
| drop `setServerErrors(null)` at submit | killed (AC-031) |
| editing a field never clears its server error | killed (AC-030) |
| drop focus in `onError` / always focus Title | killed |
| `Go to contacts` → `/` | killed |
| `messages.join(' ')` → `join('')` | killed |
| client error takes precedence over server error (`errors[field] ?? serverErrors…`) | survives, but it's **equivalent**: a server field error only arrives after a client-valid submit (`errors` is `{}`), and editing that field removes the server error before revalidation sets a client one. Precedence can't be observed |
| editing Title clears **every** server field error (`fields: {}`) | **survives** (Should-fix 2) |
| move `setServerErrors(null)` below the client-validation `return` (a client-blocked resubmit keeps the old server alert/errors) | **survives** (Should-fix 3) |

**Probes** (scratch-only tests, deleted): after a 400 on `title`, clearing Title shows no `Required.`. After a 500, clearing Title shows no `Required.` either. Both fail today. See Blocking 1.

**Per-call `onError`:** acceptable. TanStack v5 skips per-call callbacks when the observer has unmounted (there's no form state left to update, and the hook-level `onSuccess` invalidation still runs) or when a newer `mutate` supersedes. That can't happen here: the disabled button blocks it, and React flushes discrete events, as T-11 noted. Every server-error state is set in one callback, so a superseded or unmounted call never leaves half-applied state. `handleSubmit` clears `serverErrors` before calling `mutate`, so T-11's success path doesn't need to clear them. The retry-after-500 test confirms no alert remains next to the notice.

**Contact-gone:** the form stays usable, which is fine because no AC says to disable it. The alert is cleared by the next submit (any outcome) and isn't cleared by edits, which is right because no field owns it. No field gets `aria-invalid`, and the link is `/contacts`. Focus doesn't move for alert-only outcomes (contact gone, generic, notes). That matches `ContactForm` and the plan (focus only for field errors), and the `role="alert"` announces it.

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Blocking | test-writer, then implementer | web/src/features/todos/AddTodoForm.tsx:83-88 | The plan's add-form rules (plan.md:71, cited for AC-030) say "after the first failed submit **(client or server)**, fields revalidate as they change". `onError` never sets `hasFailedSubmit`, so after a server failure on a client-valid first submit, edits aren't revalidated. Example: a 400 on `title`, then the owner clears Title. The server message goes away and no `Required.` appears until the next submit. A 500 followed by clearing Title behaves the same way. I confirmed both with scratch probes. This departs from the approved plan, and from `ContactForm` (spec 004), which sets `hasFailedSubmit(true)` whenever server errors arrive (`ContactForm.tsx`, the `seenServerErrors` block). Nothing tests it. | Test-writer: add `after a 400 on title, clearing Title shows Required. without a submit [AC-030]`, and the same after a 500 (assert `aria-invalid` and the description too). Implementer: call `setHasFailedSubmit(true)` in `onError`, for every server failure, as `ContactForm` does. T-11's `onSuccess` already resets it. |
| 2 | Should-fix | test-writer | web/src/features/todos/ContactTodosSection.add.test.tsx:462 | The edit-clears test only has a Title error, so an implementation that clears **all** server field errors on any edit passes. The plan says "editing a field hides **its** server error". | Respond with `{ title: [TOO_LONG], dueDate: [dueMessage] }`, edit Title, and assert the Due date message, `aria-invalid` and description are still there. |
| 3 | Should-fix | test-writer | web/src/features/todos/ContactTodosSection.add.test.tsx:497 | AC-031 / plan.md:71 ("a new submit hides all previous server errors") is only tested with client-valid resubmits. Moving the clear below the client-validation `return` passes every test. An old `The to-do couldn't be added.` or contact-gone alert would then stay next to a fresh `Required.`. | After a 500 (or a contactId 400), clear Title, submit, and assert `Required.` shows, no `alert` remains, and no second POST is sent. |

**Notes:**
- The mapping matches the plan (plan.md:85, 245-249) and follows spec 004's `toContactFormErrors` style. `contactGone` is omitted, not `false`. Unknown and `notes` keys go to `form` verbatim, and a `contactId` message is dropped even when other keys are present. Non-`validation` `ApiError`s (including a 409, which the create endpoint doesn't return) and non-`ApiError` values get the generic message. A 400 with an empty `errors` dictionary is classified `unexpected` by `client.ts` (`isFieldErrors` requires at least one entry), so it can't fall through to an empty, silent result.
- Both alerts use `ErrorAlert`. Server messages render as React text nodes, nothing is logged, and no dependency was added. Nothing beyond the in-scope ACs.
- T-11 Nit 2 has been addressed with a "defensive" comment on the `isPending` guard.

### T-12 re-review (fix cycle 1): 2026-12-08: APPROVE

**Checks:** frontend suite 465/465 (22 files, run on a scratch copy) · `npm --prefix web run lint` pass · typecheck (`tsc -p tsconfig.app.json --noEmit`, scratch) pass · `prettier --check src/features/todos` pass. The orchestrator reports backend 649/649 and the build green. Backend untouched. No `.skip`/`.only`/`.todo` in `web/src/features/todos`.

**Finding 1 (Blocking): resolved.** `onError` in `AddTodoForm.tsx` now calls `setHasFailedSubmit(true)` for every server failure, before it sets the mapped errors. That matches plan.md:71 and `ContactForm`. The new `it.each` `shows Required. as Title description with aria-invalid when Title is cleared after %s, without a submit [AC-030]` (a 400 on title, and a 500) checks the text, the accessible description, `aria-invalid`, and that only one POST was sent.

**Findings 2 and 3 (Should-fix): resolved.** `keeps the Due date server error when only Title is edited [AC-030]` and `clears the generic alert when a resubmit is blocked by a client rule, and sends no POST [AC-031]` cover them. The production code already behaved correctly here, so these tests guard against regressions.

**Mutation checks** (fresh scratch copy of `web/`, `node_modules` symlinked, repo untouched):
| Mutation | Result |
|---|---|
| drop `setHasFailedSubmit(true)` from `onError` | killed (both `it.each` cases) |
| editing a field clears **every** server field error (`fields: {}`) | killed (`keeps the Due date server error…`) |
| move `setServerErrors(null)` below the client-rule early `return` | killed (`clears the generic alert when a resubmit is blocked…`) |

No new findings. The untracked `.vscode/` folder is still not part of this task and must stay out of the T-12 commit.

## T-13: 2026-12-08: APPROVE

**Checks:** `npm --prefix web test`: 469 passed (469), plus 6 more full runs on a scratch copy with `--maxWorkers=24`, 4 of them with 10 CPU-burner processes running: all 469/469 · `npm --prefix web run lint` pass · `npm --prefix web run typecheck` pass · `prettier --check web/src/features/todos` pass. No `.only`/`.skip`/`.todo` in `web/src/features/todos`. The orchestrator reports backend 649/649. Backend untouched. The untracked `.vscode/` folder is not part of this task and must stay out of the T-13 commit.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-032 | `sends one complete POST for an open to-do and shows it checked on a 200`, `updates the item from the response without a second to-dos GET` | yes. Uppercase-GUID routes aren't covered (Should-fix 2) |
| AC-033 | `sends one reopen POST for a done to-do and shows it unchecked on a 200` | yes |
| AC-034 | `disables only the toggled to-do and keeps its previous state while the request is held` (disabled, still unchecked, the other item enabled; checked and enabled after release) | yes |

**Mutation checks** (scratch copy of `web/`, `node_modules` symlinked, repo untouched):
| Mutation | Result |
|---|---|
| drop `disabled={setDone.isPending}` | killed (AC-034) |
| optimistic `checked={isPending ? !isDone : isDone}` | killed (AC-034) |
| always `mutate(true)` | killed (AC-033) |
| an extra `invalidateQueries` in `onSuccess` | killed (all 4) |
| item not replaced in the cache | killed (all 4) |
| `setQueryData` keyed by `updated.contactId ?? contactId` (response id, not route id) | **survives** (Should-fix 2) |

**Probes** (scratch-only tests, deleted):
- **Toggle during an in-flight to-dos refetch:** fails. I held a to-dos GET (`invalidateQueries`), clicked `Call back`, and let the complete POST answer 200. The box went checked. Then I released the held GET, which carries the old `isDone: false`, and the box went back to **unchecked**, even though the server says done. It stays wrong until the next refetch. See Should-fix 1.
- **Double-click while pending:** `user.dblClick` sends exactly one POST. The checkbox is disabled before the second click lands.
- **Uppercase GUID route** (`/contacts/<UPPER>`, API returns lowercase ids): the toggle updates correctly. The hook uses the route id (`ContactTodosSection` → `TodoItem` → `useSetTodoDone(contactId, …)`), which is the same string as `useContactTodos`'s key.
- **Request shape:** an empty body with `Content-Type: application/json`. The API's `CompleteTodo`/`ReopenTodo` bind only the route `Guid`, services, and the cancellation token, so an empty body is fine.

**Other checks:**
- **Per-item mutation:** each `TodoItem` calls its own `useSetTodoDone`, so only the toggled box is disabled. The test proves the other box stays enabled.
- **No retry:** `createQueryClient()` (`lib/queryClient.ts`, used by `main.tsx`) sets only `queries.retry`. Mutations keep TanStack's default (`retry: 0`), so a complete/reopen is never repeated, in the app or in the test providers.
- **`onSuccess` returns nothing** (block body), so the mutation settles as soon as the 200 is processed. The T-11 awaited-invalidation problem doesn't apply.
- **Missing cache entry:** the updater returns `undefined` (`page && …`), and `setQueryData` ignores that, so no empty page is created. An item that's missing from the page leaves the items unchanged (a new array, no other effect).
- **Unmount while pending:** the hook-level `onSuccess` still writes to the cache. That's harmless.
- **Test file:** the fixed 100 ms wait (toggle test line 108) only runs before a **negative** count. A correct implementation can't fail because of it, and an extra-invalidate mutant is caught well inside it (the GET starts within microtasks). Not a flake source.

**Flake triage** (the 1-of-469 failure the implementer saw once, "around line 327"): it didn't reproduce in 7 full runs here, including oversubscribed workers under CPU load. I read every line 327 candidate:
- `api/client.test.ts:327` (`bodyText` of a DELETE): fully deterministic.
- `ContactsPage.search.test.tsx:325-329`: a default-timeout `findByText` after typing, then a synchronous assertion on state set in a discrete event. Robust.
- `NewContactPage.validation.test.tsx:327`: `waitFor` on focus. Robust.
- `ContactTodosSection.add.test.tsx:327` (held-reload T-11 test): `getByRole('status', { name: 'Notifications' })` is synchronous against a region rendered from the first paint. The focus and cleared values come from an earlier commit than the notice (the notice's `navigate` is a transition), so they're settled before `findByText` resolves. Robust.
- `NewContactPage.test.tsx:327` (`expect(getLocation().pathname)` right after `findConfirmation`): the most timing-dependent line I found. `getLocation()` is written by the `Probe`'s **passive** `useEffect`. The navigation comes from a fetch callback, not a discrete event, so React flushes that effect in a scheduler task after the DOM commit that `findByText` sees. The test relies on RTL's trailing `setTimeout(0)` drain in `waitFor` landing after React's `setImmediate` flush. That normally holds, but it's an ordering assumption, not a guarantee. The same `findBy…` then `getLocation()` pattern appears in many tests.

Nothing is clearly fragile enough to rate as a finding. If it happens again, see Follow-ups.

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | planner (plan note), then test-writer, then implementer | web/src/features/todos/useTodos.ts:54-62 | A to-dos refetch that's already in flight when the 200 arrives overwrites the `setQueryData` result with the older server state, so the box flips back (confirmed by probe). AC-032 says the box shows checked after a 200. Realistic triggers: returning to the tab (`refetchOnWindowFocus`, stale time 0) and then ticking straight away, or ticking right after adding a to-do (T-11 invalidation). It only happens when the GET's response lands after the POST's, so it's rare, and it self-heals on the next refetch. The plan's cache rule ("no refetch") didn't consider this case, so I'm not rating it Blocking. | Planner: add a cache-rule note. Test-writer: hold a to-dos GET via `queryClient.invalidateQueries`, toggle with an immediate 200, release the GET with stale data, and assert the box stays checked [AC-032]. Implementer: in `onSuccess`, after `setQueryData`, if `queryClient.isFetching({ queryKey })` is non-zero, `void queryClient.invalidateQueries({ queryKey })`. Its default `cancelRefetch` cancels the stale fetch silently (keeping the new data) and refetches. The existing "no second GET" test still holds when nothing is in flight. |
| 2 | Should-fix | test-writer | web/src/features/todos/ContactTodosSection.toggle.test.tsx:26 | All fixture GUIDs are digits only, so upper and lower case are identical. Keying `setQueryData` by the response's `contactId` instead of the route id passes every test (mutant survives). T-11 already has an uppercase-route test for add. Toggle needs one too, because using `updated.contactId` is a natural refactor. | Add `updates the item when the route holds an uppercase GUID [AC-032]`, modelled on the add test (`0190a1b2-…-abcdef012345`). Serve the contact and to-dos at the uppercase path, have the POST return the lowercase `contactId`, and assert the box becomes checked. |
| 3 | Nit | none (recorded) | web/src/features/todos/useTodos.ts:42-52 | Deviations from plan.md:212-213. The signature is `useSetTodoDone(contactId, todoId)` with a `boolean` variable, where the plan has `useSetTodoDone(contactId)` with `{ todoId, done }`. The body is `undefined` (no body) where the plan has `null`. Both are acceptable: the hook is per item either way, tests don't call it directly, and "no body" is the plan's own fallback. I'm recording them here, per plan.md:127, so T-14 and FINAL treat them as agreed. | None required. |

**Notes:**
- AC-034 requires `disabled`. Under the HTML focus-fixup rule, a real browser moves focus to `body` when the focused checkbox becomes disabled, so a keyboard user who toggles with Space has to Tab back to the list. jsdom can't show this. See Open questions.

## T-14: 2026-12-08: CHANGES_REQUESTED

**Checks:** `npm --prefix web test`: 480 passed (480), 23 files · `npm --prefix web run lint` pass · `npm --prefix web run typecheck` pass · `prettier --check web/src/features/todos web/src/components` pass. No `.only`/`.skip`/`.todo` in `web/src/features/todos`. Backend untouched. The untracked `.vscode/` folder is not part of this task and must stay out of the T-14 commit.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-035 | `shows the no-longer-exists alert, refetches and drops the to-do when complete answers 404`, `… when reopen answers 404`, `moves focus to the 404 alert after a keyboard toggle and keeps it after the refetch` | yes for a first 404. A second 404 is not covered (Blocking 1) |
| AC-036 | `shows the try-again alert … when complete answers 500`, `… on a network error`, `removes the alert and checks the box when ticking again succeeds after a failure` | yes |

**Mutation checks** (scratch copy of `web/`, `node_modules` symlinked, repo untouched):
| Mutation | Result |
|---|---|
| `TodoItem` refocuses the checkbox on a 404 too (drop `!isGone`) | killed (focus test) |
| no `invalidateQueries` on 404 | killed (3 tests) |
| `isNotFound` → always `false` | killed (3 tests) |
| no `onSuccess()` clear | killed (`removes the alert …`) |
| no `tabIndex={-1}` on the gone alert | killed (focus test) |
| section effect focuses the alert regardless of `document.activeElement` | **survives** (Should-fix 2) |
| section `useLayoutEffect` → `useEffect` | survives; equivalent here (the alert is focusable as soon as it commits), not a finding |

**Probes** (scratch-only tests, deleted):
- **P1, a second 404 on another item:** fails. `Call back` answers 404 (alert focused, item removed). Then `Send invoice` is toggled from the keyboard, focus drops to `body` while pending, and its reopen answers 404. Afterwards focus is on **`body`**, not the alert. `notice` is already `{ kind: 'gone' }`, so `isGone` stays `true`, the section's effect (deps `[isGone]`) doesn't re-run, and `TodoItem` skips its own refocus because of `isGone`. The alert is also the same DOM node with the same text, so a screen reader announces nothing for the second 404.
- **P2, alert while a retry is pending:** the AC-036 alert from the first failure stays up while the retry is pending. When the retry fails again, it is the **same node** with the same text, so it isn't re-announced. plan.md:76 says the alert "is cleared when any item starts a new complete/reopen". The code clears it only on success (`ContactTodosSection.tsx:70`).
- **P3, a 500 on `Call back` then a 404 on `Send invoice`:** passes. One alert, it switches to `This to-do no longer exists.`, and it takes focus (`isGone` goes false → true).

**Other checks:**
- **Callbacks in a fresh `outcome` object each render:** fine with query-core 5.104. `useMutation` calls `observer.setOptions` on each render, and the observer pushes the new options into the current mutation while it is `pending` (`mutationObserver.js:62`), so the latest callbacks run. The closures capture only `setNotice` (stable) and `todo.title`. Hook-level callbacks still run if the item unmounts while pending, and `setNotice` belongs to the section, which stays mounted.
- **`onError` returns nothing** (block body, `void invalidateQueries`), so the mutation settles straight away and the checkbox isn't held disabled until the refetch finishes.
- **Layout-effect order:** child layout effects run before the parent's. When the notice and the mutation's error state commit together, `TodoItem` skips (it reads `isGone` from its own `setDone.error`), then the section focuses the alert. When they commit separately, the section focuses the alert first and `TodoItem` skips later. Robust in both orders for a **first** 404.
- **`ErrorAlert` `ref`/`tabIndex`:** React 19 ref-as-prop works (the focus test passes). Only the gone alert passes `tabIndex`, so every other `ErrorAlert` renders without a `tabindex` attribute and isn't focusable.
- **Interaction with add / load errors:** the add form's alerts live inside the form, and the to-dos load-error alert lives in the body. Both are independent of the notice. After a 404, if the refetch fails, the section shows both the gone alert and the load error. That's acceptable (two different facts).

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Blocking | test-writer, then implementer | web/src/features/todos/ContactTodosSection.tsx:24-27, :70; web/src/features/todos/useTodos.ts:66-77 | The notice isn't cleared when a new complete/reopen **starts** (plan.md:76), only on success. Consequences, confirmed by P1 and P2: (a) after one 404, a second 404 on another item leaves keyboard focus on `body` (the section's effect doesn't re-run because `isGone` is unchanged, and `TodoItem` skips its own refocus), which breaks the owner's focus decision (plan.md:78); (b) a repeated identical failure or 404 isn't re-announced, because the same alert node keeps the same text. | Test-writer: add (1) `moves focus to the alert again when a second to-do answers 404 [AC-035]`: after the first 404 has removed `Call back`, toggle `Send invoice` from the keyboard, hold it, `dropFocus`, release a 404, then assert the alert has focus; and (2) `removes the alert while a retry is pending [AC-036]`: after a 500, tick again with a held POST and assert `queryByRole('alert')` is null while pending. Implementer: add a start callback to `SetTodoDoneOutcome` (for example `onStart`, called from a hook-level `onMutate`) that clears the notice, so the next failure mounts a fresh alert and `isGone` goes false → true. |
| 2 | Should-fix | test-writer | web/src/features/todos/ContactTodosSection.toggle.test.tsx (after line 307) | The "only if focus is still on `body`" condition for the 404 alert (plan.md:78, owner-confirmed) has no test: a section effect that always focuses the alert passes every test, so the alert could steal focus from a user who has already moved on. | Add `does not move focus to the 404 alert when the owner moved focus elsewhere while pending [AC-035]`, modelled on `does not pull focus back …` (line 230): hold a 404, `dropFocus`, focus the `Title` textbox, release, and assert `Title` keeps focus after the alert shows. |

### T-14 re-review (fix cycle 1): 2026-12-08: APPROVE

**Checks:** `npm --prefix web test`: 483 passed (483), 23 files · lint pass · typecheck pass · `prettier --check web/src/features/todos web/src/components` pass. No `.only`/`.skip`/`.todo`.

**Blocking 1: resolved.** `SetTodoDoneOutcome` gains `onStart`, which is passed as the hook-level `onMutate` (`useTodos.ts:60`). The section clears its notice on start (`onStart: () => onNotice(null)`), so the next failure mounts a fresh alert, and the `[isGone]` effect fires again (false → true). New tests in `alert lifecycle and focus ownership`: `moves focus to the alert again when a second to-do answers 404 [AC-035]` and `removes the alert while a retry is pending and shows it again when the retry fails [AC-036]`. **Should-fix 2: resolved** by `does not pull focus to the 404 alert when the owner moved it elsewhere while pending [AC-035]`.

**Mutation checks** (scratch copy):
| Mutation | Result |
|---|---|
| section effect always focuses the alert | killed (focus-ownership guard) |
| no `onMutate: onStart` | killed (both new Blocking-1 tests) |
| `onStart` a no-op in the section | killed (both) |
| no clear in `onSuccess` | survives; see Nit 3 |

**Robustness probes** (scratch-only, 3 runs each, all passed):
- A second 404 that starts while the first 404's refetch is still held. Focus ends on the fresh alert, and stays there after the held refetch and the second refetch remove both items.
- Both items pending at once, both answer 404. The first 404 focuses the alert. The second only updates the notice (`isGone` stays true), and focus stays on the same alert. It isn't re-announced, which is acceptable (same message, already focused).
- A 500 on `Call back`, then a keyboard toggle of `Send invoice` that answers 404. The 500 alert is cleared on start, and the 404 alert shows and takes focus.
- The 404 alert is focused while another item is pending. That item's 200 clears the alert, and focus lands on the item's checkbox (not `body`). Its 500 replaces the alert, and focus also lands on its checkbox.

**New findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 3 | Nit | none required | web/src/features/todos/ContactTodosSection.tsx (`onSuccess: () => onNotice(null)`) | Since the start clear landed, the success clear only matters when another item failed while this one was pending. In that case it hides the other item's failure (or the 404 notice) because of an unrelated success. plan.md:76 names only "cleared when any item starts". Every test passes without it. | Optionally drop the `onSuccess` clear, so the notice follows plan.md:76 exactly. |

## T-15: 2026-12-08: APPROVE

**Checks:** `npm --prefix web test`: 487 passed (487), 23 files · `npm --prefix web run lint` pass · `npm --prefix web run typecheck` pass · `npm --prefix web run build` pass · `dotnet format --verify-no-changes` pass. The backend wasn't touched. The orchestrator reports backend 649/649. No `.only`/`.skip`/`.todo` were added. The untracked `.vscode/` folder must stay out of the T-15 commit.

**Spec 004 test edits:** both files have only additions. `NewContactPage.validation.test.tsx` gains a new `describe` (AC-054). `NewContactPage.test.tsx` gains a new `describe` (AC-051) and one two-line comment in `sends one POST with the trimmed values of all six fields [AC-038]`. That comment is plan item 6 (Q8). The padded `' ada@example.com '` and the expected body are unchanged, because the test still passes: jsdom sanitizes the value before the app reads it. So this is the "comment only" case of item 6. No other spec 004 hunk.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-054 (create) | `renders Email as a type="email" input that is still a textbox named Email`, `shows the app message for ada@ on submit and sends nothing, as the form has novalidate` | yes |
| AC-051 (create) | `disables Cancel while the POST is held and stays on the create page when it is clicked`, `enables Cancel again after a 500 and it leads to the contacts list` | yes |

**Mutation checks** (scratch copy, `node_modules` symlinked, deleted afterwards):
| Mutation | Result |
|---|---|
| drop `noValidate` | killed (the new AC-054 behaviour test, plus spec 004's attribute test). jsdom does run interactive validation for `type="email"`, so the AC-054 test proves the app's message shows instead of the browser's |
| Cancel `onClick` with no `preventDefault` | killed (held-POST test) |
| `aria-disabled` always `'true'` | killed (after-500 test) |
| no `aria-disabled` | killed (held-POST test) |

**Other checks:**
- **Cancel semantics:** this matches plan.md:66. Cancel stays a `Link` with an `href`, so it is still focusable and in the tab order. It is announced as disabled through `aria-disabled="true"`. React Router's `Link` runs the user's `onClick` first and skips navigation when `defaultPrevented` is set. Enter on a focused link fires `click`, so the same guard blocks keyboard activation. The test covers only the mouse click, which is the same code path, so this isn't a finding. A middle-click or Ctrl/Cmd+click can still open `/contacts` in a new tab. That's harmless (no navigation away from the form), and it isn't a finding.
- **`type="email"` in real browsers:** browsers apply the same value sanitization as jsdom: the HTML spec strips leading/trailing ASCII whitespace and line breaks from an email input's value. So in the real app, padded input reaches the form already trimmed, and `toCreateContactRequest` trims again. In a controlled React input, the sanitized `.value` matches state, so React doesn't rewrite the field, and a trailing space typed mid-entry stays visible without being sent. Because of `noValidate`, no browser bubble blocks submit. Default UA styles don't paint `:invalid` before interaction.

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | test-writer (needs owner approval: spec 004 test file) | web/src/features/contacts/NewContactPage.test.tsx:20-24 (`renderCreatePage`) | **Pre-existing since T-07, not caused by T-15.** Since T-07, a successful create navigates to `/contacts/{newId}`, and the detail page GETs `/api/contacts/00000000-0000-7000-8000-00000000ffff`. Five spec 004 tests don't register that GET, so MSW prints `intercepted a request without a matching request handler` for each: `sends one POST with the trimmed values of all six fields [AC-038]`, `sends the other five fields as null … [AC-034]`, `sends one POST with no error when every field is at exactly its maximum length [AC-034]`, `sends no second POST on a second click of the Saving… button [AC-039]` and `sends no second POST when Enter is pressed in First name [AC-039]`. The orchestrator's report listed only the first two. `onUnhandledRequest: 'error'` (web/src/test/setup.ts:6) doesn't fail them. In MSW 2.15, `'error'` logs to stderr and makes that `fetch` reject with a network `TypeError`. It doesn't throw into the test. TanStack Query catches the rejection, the detail page ends in its load-error state, and these tests assert only on the POSTs. So they pass, but the noise hides real stray requests, and the tests end on an error screen. | Setup only, no assertion change. Add one line at the top of `renderCreatePage()`: `serveContact(aContact({ id: '00000000-0000-7000-8000-00000000ffff' }))` (both helpers are already imported). The AC-052 tests that call `serveContact` with names still win, because `server.use` prepends. A scratch probe gave 0 MSW warnings and 41/41 passing in that file, twice. This is an edit to a spec 004 test file, so the owner must approve it first (e.g. as a plan amendment or a chore). Until then, treat it as a recommendation. |
| 2 | Should-fix | implementer (plan/owner call) | web/src/features/contacts/ContactForm.tsx:155-163 | AC-051 says "show Cancel as disabled". Assistive tech gets `aria-disabled`, but a sighted user sees an unchanged, active-looking link that does nothing when clicked. No CSS targets `[aria-disabled='true']`. | Add a muted style for `a[aria-disabled='true']` in `ContactForm.module.css` (e.g. reduced opacity, `cursor: not-allowed`), or record that the plan intends no visual change. jsdom can't verify this, so check it by inspection and in the owner's NFR-008 visual check. |
| 3 | Nit | planner (FINAL) | spec.md NFR-008 | The manual check doesn't mention the Email input. | At FINAL, add one step: in a real browser, type `  ada@example.com  ` and save, and confirm the stored email is trimmed. Type `ada@` and save, and confirm the app's `Must be a valid email address.` shows with no browser bubble. |

## T-16: 2026-12-08: CHANGES_REQUESTED

**Checks:** `npm --prefix web test`: 504 passed (504), 24 files · `npm --prefix web run lint` pass (exit 0) · `npm --prefix web run typecheck` pass · `prettier --check web/src` (read-only) pass. Running `EditContactPage` and `App.test` with `--reporter=verbose` gave 0 MSW "without a matching request handler" lines. The backend wasn't touched. No `.only`/`.skip`/`.todo` were added. `web/README.md` and `web/tsconfig.json` show no diff. The untracked `.vscode/` folder must stay out of the commit.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-037 | `shows the Edit contact heading, six prefilled fields, …when opened directly`, `shows null fields as empty inputs`, `opens the same prefilled form when Edit is clicked on the detail page`; `toContactFormValues` unit tests (2) | yes |
| AC-038 | `shows Loading contact… in main and no form while the GET is held`, `…Contact not found … after a 404`, `…for an id that is not a GUID`, `shows the alert with Try again and no form after a 500, then the form after Try again` | yes (first-load states) |
| AC-039 | the three `Edit contact page: client rules` tests (Required., 101 chars, `ada@`; focus; no PUT) | yes |
| AC-049 | `keeps what the owner typed when the contact is fetched again with other values` | **no**: covers only a refetch that succeeds. A refetch that fails (500) or answers 404 is untested, and it resets the form (finding 1) |
| AC-050 | `goes to the contact detail page with no PUT when the form is unchanged`, `…after the fields were edited` | yes |
| AC-054 (edit) | `renders Email as a type="email" input that is still a textbox named Email` | yes |
| AC-004 (edit route) | `has an empty Notifications region outside main from the first render on /contacts/{id}/edit` | yes |

**Probe (scratch copy, `node_modules` symlinked):** load the edit page, replace First name with `Augusta`, then `queryClient.invalidateQueries({ queryKey: ['contacts'] })` with the GET now answering 500, and separately 404.
- 500: the heading `Edit contact` and the form are gone. The page shows `Couldn't load this contact.` with `Try again`, and `Augusta` is lost.
- 404: the form is replaced by `Contact not found`, and the typed values are lost.

In the same scratch copy I changed `EditContactPage` to the plan's order (`if (!contact.data) return contactLoadState(contact)`, otherwise the form). Both probes then kept `Augusta` with no alert, and the full suite passed, 506/506 including the 2 probes.

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Blocking | test-writer, then implementer | web/src/features/contacts/EditContactPage.tsx:11-13 (via `ContactLoadState.tsx:17-33`) | **AC-049 violation, and the plan's edit-page rendering rules are not followed.** plan.md:56-60 says "first match wins: 1. `contact.data` → form … Once the contact has loaded, the form never unmounts, so a background refetch (success, failure, or 404) can't reset what the owner typed." The page runs `contactLoadState(contact)` first, and that function checks `isNotFound(error)` and `isError` before it looks at data. TanStack keeps `data` but sets `isError` when a refetch fails. So a failed background refetch unmounts `ContactForm`, and everything the owner typed is lost. The realistic trigger is window focus: `refetchOnWindowFocus` is on and `staleTime` is 0, so tabbing away to copy an email and coming back refetches. Under T-02's policy a 500 is retried once and then fails. A 404 (the contact was deleted elsewhere) replaces the form with `Contact not found`. Per the plan, the form should stay so that T-18's save-time 404 alert (AC-044) can tell the owner. T-21's `refetchUnlessNotFound` doesn't help here: the query's last error isn't a 404 until this refetch fails. This is the T-05 finding again: the existing AC-049 test covers only a successful refetch. | **test-writer:** in the `Edit contact page: background refetch` describe, add two tests modelled on the existing AC-049 test. Load the page, type `Augusta`, then invalidate with the GET answering (a) `problemJson(500)` and (b) `problemJson(404)`. Wait until 2 GETs are recorded. Then assert that the `Edit contact` heading is still shown, First name is `Augusta`, the other fields keep their loaded values, there is no `alert`, and there is no `Contact not found` heading [AC-049]. Both fail today. **implementer:** follow plan.md:56-60 literally, with data first. For example, in `EditContactPage`: `if (!contact.data) return contactLoadState(contact)` and then render the form. Leave `contactLoadState` and the detail page unchanged: the detail page needs error-over-data (AC-009, T-05 finding). Verified in scratch: the suite stays green. |

**Other checks:**
- **Detail page refactor:** `contactLoadState(contact, isNotFound(todos.error))` is the old if-chain moved as written, with the same predicates and order (not found from either query, then `isFetching && (!data \|\| isError)`, then `isError`). The `.message` class moved to `ContactLoadState.module.css` with the same rule. The T-05 refetch-failure test and the T-09 to-dos 404 tests are in the green suite unchanged. Detail behaviour is unchanged.
- **`contactLoadState` order vs. edit rules 2-3:** the plan says loading comes before not-found, and the helper checks not-found first. With no data, a refetch resets `error` to null (see the T-09 review), so the two orders give the same screen. Once finding 1 is fixed, this is not a finding.
- **`initialValues` read once:** it is used only as the `useState` initial value. `toContactFormValues` builds a new object on every render, so any effect that reset the form from it would break the existing AC-049 success test.
- **Cancel:** `cancelTo={`/contacts/${encodeURIComponent(id)}`}` uses the route `id`, which matches the detail page's `Edit` link (`ContactDetailPage.tsx:23`) (see the T-10 review on route ids). The T-15 `a[aria-disabled='true']` style lives in `ContactForm.module.css` under `.actions`, so it applies on the edit page too. It can't be exercised yet, because `isSaving` is `false` until T-17.
- **`onSubmit` no-op:** `onSubmit={() => {}}` is what the task asks for ("doesn't PUT yet"). The client-rule tests check that no PUT is sent, and T-17 replaces it.
- **`toContactFormValues`:** maps `null` to `''` and doesn't trim (it's a display mapping). The unit tests pin both.

### T-16 re-review (fix cycle 1): 2026-12-08: APPROVE

**Checks:** `npm --prefix web test`: 506 passed (506), 24 files · lint pass (exit 0) · typecheck pass · `prettier --check web/src` (read-only) clean · 0 MSW unhandled-request lines in `EditContactPage.test.tsx` (verbose).

**Finding 1 (Blocking): resolved.**
- **Tests:** the test-writer added `it.each([['500', 500], ['404', 404]])` `keeps the form and typed values, with no alert or not-found state, when the refetch fails with %s [AC-049]` (`EditContactPage.test.tsx:300-335`). Each case loads the page and types `Augusta`, then invalidates with the GET failing and waits until 2 GETs are recorded. It then asserts the `Edit contact` heading, no `alert`, no `Contact not found`, First name `Augusta` and the other five loaded values. The orchestrator confirmed both cases failed against the old code. They match the probes I ran in the first review.
- **Code:** `EditContactPage.tsx:12` is now `if (!contact.data) return contactLoadState(contact)`, then the form, which is plan.md:56-60 data first. `ContactLoadState.tsx` and `ContactDetailPage.tsx` are unchanged, so the detail page keeps showing errors ahead of data.

The fix is the same one I validated in scratch in the first review, so I didn't run a new mutation check. No new findings.

## T-17: 2026-12-08: APPROVE

**Checks:** `npm --prefix web test`: 518 passed (518), 25 files · `npm --prefix web run lint` pass (exit 0, no warnings) · `npm --prefix web run typecheck` pass · `prettier --check web/src` (read-only) clean. Running `EditContactPage`, `NewContactPage` and `contactFormRules` with `--reporter=verbose` gave 0 MSW "without a matching request handler" lines. The backend wasn't touched. No `.only`/`.skip`/`.todo` were added. The untracked `.vscode/` folder must stay out of the commit.

**Spec 004 test edits:** none. `NewContactPage*.test.tsx` have no diff. `contactFormRules.test.ts` has only additions: the import, `toUpdateContactRequest` (2 tests), and the plan item 7 Nit 28 table (`describe.each` over both mappers × blank/whitespace-only first name → `''`). The existing `toCreateContactRequest` tests are unchanged and green. `toCreateContactRequest` is now an alias of the same private `toContactRequest` with an unchanged body, so create behaviour is unchanged.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-040 | `sends one PUT with all six fields trimmed and a cleared Company as null`, `still sends one PUT with the loaded values when nothing was changed`; unit `toUpdateContactRequest` trims (padded Email) / blanks → null | yes. Email trimming is unit-only, per plan item 6 (jsdom sanitization) |
| AC-041 | `shows a disabled Saving… button and sends no second PUT on a second click or Enter` | yes |
| AC-047 | `replaces the edit page with the detail page, announced and showing the saved values at once` | yes (held follow-up GET proves the values come from the PUT response; `goBack` proves replace) |
| AC-048 | `fetches the contacts list again after a save, showing loading rather than a stale table` | yes |
| AC-051 (edit) | `shows Cancel as aria-disabled and stays on the edit page when it is clicked` | yes |

**Mutation checks** (scratch copy, `node_modules` symlinked, `src/features/contacts` tests, 301 tests):
| Mutation | Result |
|---|---|
| drop `setQueryData(detail)` | killed (AC-047) |
| drop `removeQueries(lists)` | killed (AC-048) |
| `invalidateQueries(lists)` instead of remove | killed (AC-048) |
| `removeQueries(contactKeys.all)` instead of lists | killed (AC-047) |
| navigate without `replace` | killed (AC-047 `goBack`) |
| notice from the loaded contact, not the response | killed |
| no notice state | killed |
| navigate to `/contacts` | killed (4) |
| `isSaving={false}` | killed (2) |
| untrimmed first name in the shared mapper | killed (6, unit and page) |
| `setQueryData` keyed by `updated.id` instead of the route `id` | **survived** (Nit 2) |

**Probes** (scratch, not committed):
- **In-flight detail GET when the PUT succeeds.** I started a detail refetch with `invalidateQueries` and held it, then saved. When the edit page unmounts, the held GET is aborted: `useContact` passes `signal`, so TanStack cancels a consumed-signal fetch once its last observer leaves. The detail page then mounts and sends its own GET. A MutationObserver on `h1` only ever saw `Augusta Lovelace`, before and after both GETs were released. So the T-13 setQueryData race doesn't apply here, because the only observer of the detail key unmounts at the navigation.
- **Detail page refetch on mount:** yes. `staleTime` is 0, so the detail page's observer sends one GET on mount. That is the GET the AC-047 test holds. The edit page's own observer doesn't refetch after `setQueryData`, because the data is fresh and nothing invalidates it, so the edit page sends no stray GET (plan.md:36).
- **Failed PUT (500):** `Save` comes back enabled, Cancel has no `aria-disabled`, and the address stays `/contacts/{id}/edit`. No message is shown yet, which is expected (T-18).
- **Browser Back while the PUT is held, then 200:** the detail page shows `Augusta Lovelace` from the cache and no notice. This works because the cache writes are in the hook-level `onSuccess`, which still runs after the page unmounts (see Nit 1).
- **Double submit:** the button is `disabled`, and `ContactForm.handleSubmit` returns early when `isSaving`. Enter does nothing because implicit submission skips a disabled default button. The mutation isn't retried (TanStack's mutation default).
- **Saved name, route id:** the notice uses `contactDisplayName(updated)` (the response). The PUT URL, the cache key and the navigation path all use the route `id` (`encodeURIComponent` on both URLs), so uppercase or N-format GUID routes stay consistent (see the T-10 review).

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Nit | planner (record) | web/src/features/contacts/useContacts.ts:63-67 vs plan.md:36, plan.md:202 | The plan puts the update cache actions "in the page's per-call `onSuccess` in one synchronous callback". The code does `setQueryData` + `removeQueries(lists)` in the hook-level `onSuccess`, and `navigate(replace)` in the page's per-call `onSuccess`. The order the task requires (set detail → remove lists → navigate) still holds. TanStack runs the hook callback first, and it doesn't return a promise, so nothing is awaited (see the T-11 review). The split is arguably better: if the owner leaves with browser Back mid-save, the cache is still corrected (probe above). It also matches `useCreateContact`. | Amend plan.md:36/202 to describe the split as built. No code change. |
| 2 | Nit | test-writer (optional) | web/src/features/contacts/EditContactPage.save.test.tsx | Keying `setQueryData` by `updated.id` instead of the route `id` survives every test. Fixture GUIDs are digits only (see the T-10 and T-13 reviews). The current code is correct. | Optional: an AC-047 variant with a GUID that has letters, routed in uppercase, where the response `id` is lowercase and the follow-up GET is held. It should assert that the heading shows the saved name. |
| 3 | Nit | test-writer (optional) | web/src/features/contacts/EditContactPage.save.test.tsx:229-232 | After `followUp.resolve()`, the held GET answers with the pre-update contact, and the test asserts that the heading goes back to `Ada Lovelace`. It reads as if a revert after save is the expected behaviour. Really it only shows that the page displays what the server returns. | Have the follow-up GET return the saved contact (`Augusta`) and assert that heading, or add a comment saying the stale reply is a deliberate test artifact. |

## T-18: 2026-12-08: APPROVE

**Checks:** `npm --prefix web test`: 537 passed (537) · `npm --prefix web run lint` pass · `npm --prefix web run typecheck` pass · `prettier --check web/src/features/contacts` (read-only) clean. Running `EditContactPage.save.test.tsx` with `--reporter=verbose` gave 0 MSW "without a matching request handler" lines. The backend wasn't touched. No `.only`/`.skip`/`.todo` were added. The untracked `.vscode/` folder must stay out of the commit.

**Spec 004 tests and create mode:** `contactFormErrors.test.ts` has only additions (a new `update mode` describe), and `NewContactPage*.test.tsx` have no diff. `toContactFormErrors(error)` defaults to `'create'`, and the 404 branch is gated on `mode === 'update'`, so create behaviour is unchanged. The unit test `still maps a 404 to the save-failed message in create mode and by default` pins this. The 404 check is `error instanceof ApiError && error.status === 404`, which is the same thing as plan.md:87's `isNotFound`.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-042 | `shows each 400 message verbatim under its field and keeps the values`, `shows a key that matches no field in an alert, verbatim, …`, `removes only the edited field's server error when it is edited`; unit `maps a validation error the same in update mode` | yes |
| AC-043 | `shows the duplicate message under Email, focuses Email and keeps the values`; unit `maps a conflict the same in update mode` | yes |
| AC-044 | `shows the contact-gone alert with a Go to contacts link and keeps the values` (also asserts that `Problem 404`, the API title, is never shown); unit `maps a 404 to contactGone …` | yes |
| AC-045 | `shows the save-failed alert for %s …` (500, network error, 400 without errors; Save enabled; no gone link); unit table incl. a plain `Error`, with no `contactGone` key | yes |
| AC-046 | `clears the duplicate message while the second attempt is held, then shows only the new error`, `shows no alert and the detail page with the updated notice when a retry succeeds after a 404`, `clears the old alert when a resubmit is blocked by a client rule, and sends no PUT` | yes, with one gap for the gone alert (Should-fix 1) |

**How the errors clear.** `serverErrors` is `useMemo` over `updateContact.error`, so its identity changes only when the mutation's error changes. A new `mutate` creates a new mutation whose state is `pending` with `error: null`, so the memo becomes `null` while the request is pending. On top of that, `ContactForm.handleSubmit` sets `serverHidden` on every submit. That flag is what clears the old alert on a client-blocked resubmit, where no mutate happens and `error` keeps its old identity. A background refetch of the contact doesn't touch the mutation, so the errors survive it (probe 4).

**Mutation checks** (scratch copy, `node_modules` symlinked, `src/features/contacts` tests, 320 tests):
| Mutation | Result |
|---|---|
| contact-gone alert without `!serverHidden` (`ContactForm.tsx:159`) | **survived** (Should-fix 1) |
| no `setHasFailedSubmit(true)` when server errors arrive | killed (spec 004 create test `shows the client rule instead of the duplicate message …`; the form is shared) |
| no `setDismissed(new Set())` reset on new errors | killed (15) |

**Probes** (scratch, not committed; all behaved correctly):
1. **T-12 parity: live re-check after a server failure.** After a 500, clearing First name shows `Required.` without a resubmit. `ContactForm` sets `hasFailedSubmit` on server errors, and the edit page shares it. There's no edit-page test for this, but the spec 004 create test kills the mutant, and no T-18 AC states it.
2. **Client-blocked resubmit after a 404.** The gone alert disappears. This is correct today, but untested (Should-fix 1).
3. **The same 409 twice.** Email is focused again after focus was moved to Phone in between: a new error object means a new focus request.
4. **A 404 on update, then a background refetch whose GET is a 404, with typed input.** The form, the typed Company value, and the gone alert all stay.
5. **`Go to contacts`** navigates to `/contacts`.
6. **Alerts are not focused.** After the 404, focus isn't inside the alert, which is consistent with spec 004.
7. **A 400 on `email` and `lastName`** focuses Last name, the first field in form order.

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | test-writer | web/src/features/contacts/EditContactPage.save.test.tsx:533 | The contact-gone alert is its own render branch (`ContactForm.tsx:159`), separate from the `form` alert. The client-blocked resubmit test only uses a 500, so dropping `!serverHidden` from the gone branch passes every test. After a 404, if the owner clears First name and submits, the gone alert would stay next to the new client error, which goes against AC-046. The code is correct now (probe 2). | Make that test an `it.each` over 500 (`SAVE_FAILED`) and 404 (`GONE_MESSAGE`). Or add a 404 case asserting that, after `user.clear(First name)` + Save, `queryByText(GONE_MESSAGE)` is null and only 1 PUT was recorded. |
| 2 | Nit | test-writer (optional) | web/src/features/contacts/EditContactPage.save.test.tsx:304 | `expectValuesKept` compares against the loaded contact, and the AC-042..AC-045 tests save without typing anything. A form that reset to `initialValues` would still pass. "Keep the owner's input" is only really shown by the AC-042 edit-one-field test and the spec 004 create tests. | Change one field (e.g. Company) before Save in the AC-044/AC-045 tests and assert the typed value afterwards. |

## T-19: 2026-12-08: APPROVE

**Checks:** `npm --prefix web test`: 544 passed (544) · `npm --prefix web run lint` pass (no warnings) · `npm --prefix web run typecheck` pass · `npm --prefix web run build` pass · `prettier --check` (read-only) on the 5 touched web files is clean. Running `ContactDetailPage.delete.test.tsx` with `--reporter=verbose` gave 0 MSW "without a matching request handler" lines. The backend wasn't touched. No `.only`/`.skip`/`.todo`. The `tasks.md` diff is only the `[~]` status change. The untracked `.vscode/` folder must stay out of the commit.

**ADR-0011 conformance** (`web/src/components/ModalDialog.tsx`): the props match plan.md:270-277 exactly. The dialog is portalled to `document.body` with `role="dialog"`, `aria-modal="true"`, and `aria-labelledby`/`aria-describedby` from `useId`. On open, every other `body` child is made `inert`, each one's previous attribute value is saved and restored exactly, and children added while it's open are left alone. One `document` `keydown` listener handles both keys. Escape is gated on `dismissible` through a latest-props ref. Tab and Shift+Tab wrap with `preventDefault()`, and focus is pulled in from outside. The focusable query filters out `:disabled`. The listener is removed on unmount. Initial focus is set through `initialFocusRef`, and the opener is restored in cleanup. If the opener has been detached, `focus()` does nothing and focus stays where it is. `DeleteContactDialog` renders `Cancel` then `Delete`, and `Delete` has no handler yet, as the task says.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-055 | `opens a named, described dialog with Cancel and Delete, focuses Cancel and sends no DELETE` | yes (name, description, `aria-modal`, both buttons, focus, 0 DELETE) |
| AC-056 | `closes with Cancel, sends no DELETE and returns focus to Delete contact`, `closes with Escape, …` | yes on the main path. When the page leaves and re-enters the loaded state, focus is not returned (Should-fix 1) |
| NFR-007 (component) | `wraps Tab from Delete back to Cancel`, `wraps Shift+Tab from Cancel to Delete`, `marks the page behind the dialog inert while open and restores it on close` | yes for what plan.md:361 lists. The pull-in and `:disabled` paths aren't exercised until T-20 (see Notes) |

**Mutation checks** (scratch copy, `node_modules` symlinked, the delete test file):
| Mutation | Result |
|---|---|
| no portal / overlay not excluded from the inert pass | killed (1) |
| no initial focus on Cancel | killed (3) |
| no `opener?.focus()` in cleanup | killed (2) |
| no `preventDefault()` on the Tab wrap | killed (2) |
| always `removeAttribute('inert')` on close (previous value not restored) | **survived** (Nit 2) |
| drop the `\|\| outside` pull-in clauses | survived (T-20, see Notes) |
| drop the `:disabled` filter | survived (T-20, see Notes) |

**Probes** (scratch, not committed):
1. **StrictMode** (`main.tsx` uses it, but the tests don't): with `<StrictMode><App/></StrictMode>`, Cancel gets focus and the background is inert. After Escape, focus returns to `Delete contact` and 0 `[inert]` elements remain. The double effect run captures the opener again correctly, because the first cleanup refocuses it.
2. **Pre-existing `inert="x"` on a body sibling, plus a sibling added while the dialog is open:** after close, the first is back to `x` and the second never gets `inert`. Correct, but untested (Nit 2).
3. **Navigation while open** (clicking the `Contacts` link, which works because jsdom doesn't enforce inert): the dialog unmounts and 0 `[inert]` remain. The detached opener's `focus()` is a no-op.
4. **Tab and Shift+Tab with focus on body while open:** focus goes to Cancel and Delete respectively. Correct, but not yet tested.
5. **The dialog is open, and a background contact refetch fails (500):** the error screen with `Try again` replaces the page, so the dialog unmounts and `inert` is cleared. After **Try again** succeeds, **the dialog appears again by itself**, and its remembered opener is the now-detached `Try again` button. Closing it leaves focus on `body`, not on `Delete contact` (Should-fix 1).
6. **Focus theft by T-13/T-14 effects:** both refocus only when `document.activeElement === body`. While the dialog is open, focus is on a dialog button, so they don't fire. In T-20, focus drops to `body` when Delete disables both buttons, and a to-do toggle settling at that moment would call `focus()` on a checkbox inside `#root`. A real browser refuses focus inside an `inert` subtree, so that's fine there. jsdom would allow it, so a T-20 test that combines the two would be misleading.

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | test-writer, then implementer | web/src/features/contacts/ContactDetailPage.tsx:15,19,31 | `deleting` survives while the page shows a load state (loading, or the error with Try again). The early return unmounts the dialog, and once the contact is loaded again the dialog reopens without the owner activating `Delete contact`. Its opener is then the removed `Try again` button, so Cancel or Escape leaves focus on `body`, which goes against AC-056's "return focus to the Delete contact button" (probe 5). The trigger is realistic: `refetchOnWindowFocus` while the dialog is open, then a 500. | Test: open the dialog, `queryClient.invalidateQueries()` with the contact GET answering 500 once, click `Try again`, then assert that `queryByRole('dialog')` is null (and `Delete contact` still opens it, with focus returning to it on Cancel). Code: close the dialog when the page leaves the loaded state, e.g. `if (loadState) { if (deleting) setDeleting(false); return loadState }`, or an effect keyed on the load state. Check that this still holds once T-20's pending DELETE exists: the plan navigates on 204/404 either way. |
| 2 | Nit | test-writer (optional) | web/src/features/contacts/ContactDetailPage.delete.test.tsx:85 | ADR-0011 says each sibling's *previous* `inert` value is restored. No test has a body sibling that was already inert, so a blanket `removeAttribute` survives. The code is correct (probe 2). | Append a `div` with `inert` to `document.body` before opening, then assert it still has `inert` after Cancel (remove it in `onTestFinished`). This could live in a small `ModalDialog.test.tsx` if spec 006 reuses the component. |

**Notes:**
- For T-20: once `Delete` disables both buttons, focus falls to `body`. The `|| outside` pull-in, the `:disabled` filter, and the `dismissible` gate are what keep Tab/Escape correct then (plan.md:408), and all three are currently untested (their mutants survive). The T-20 tests should press Tab/Shift+Tab and Escape while the DELETE is held and assert where focus lands (on an enabled dialog control, or no change) and that the dialog stays open.
- For T-20: the Notifications region (`AppLayout.tsx:17`) is inside `#root`, which is `inert` while the dialog is open. The dialog's cleanup (a passive effect) removes `inert` after the commit that navigates and renders the deleted notice. Screen readers may ignore live-region changes inside an inert subtree, so the NFR-008 manual check should specifically confirm that the `deleted` notice is announced.
- Background scroll is not locked and the overlay has no `z-index`. Neither is required by the plan; the owner can check them visually in NFR-008.
- The `FOCUSABLE` selector doesn't exclude `tabindex="-1"` on native controls or hidden elements. This doesn't matter for two buttons (plus T-20's alert), but it's worth knowing if spec 006 reuses the dialog with richer content.

## T-20: 2026-12-08: APPROVE

**Checks:** `npm --prefix web test`: 554 passed (554), 26 files · `npm --prefix web run lint` exit 0 · `npm --prefix web run typecheck` exit 0 · `npm --prefix web run build` pass · `prettier --check` (read-only) on the 5 touched web files is clean. `ContactDetailPage.delete.test.tsx --reporter=verbose` gave 0 MSW "without a matching request handler" lines. No `.only`/`.skip`/`.todo`/`console.*` in the touched files. The backend wasn't touched. The `tasks.md` diff is only the `[~]` status change. The untracked `.vscode/` must stay out of the commit.

**Conformance:** `DeleteContactDialog` sends one `DELETE` through `apiDelete` (NFR-003). `Deleting…`, both buttons `disabled`, and `dismissible={!busy}` match AC-057 and plan.md:84. A 404 resolves as success, with a comment, and isn't swallowed silently (plan.md:200). The in-dialog `ErrorAlert` carries the plan's exact text (plan.md:343). Success does `navigate('/contacts', { replace: true, state: noticeState(deletedNotice(name)) })` and then removes queries in the same synchronous `onSuccess`. Mutation `retry` stays at the default of 0. No circular import: `features/todos/*` imports nothing from `features/contacts/`, so the edge only goes contacts → todos, which `ContactDetailPage` already had. The container's `tabIndex={-1}` plus "Tab with no enabled focusables focuses the container" extends ADR-0011 line 20 sensibly. The container is excluded from `FOCUSABLE`, so it never joins the wrap.

Deviations from the plan's text, recorded for FINAL/documenter:
(a) plan.md:199-202 puts the cache actions in the page's per-call `onSuccess` with `useDeleteContact(id)`. The build uses a hook-level `onSuccess` plus an `onDeleted` callback. That's equivalent or better, because hook-level callbacks still run if the dialog unmounts mid-request, and per-call callbacks don't.
(b) plan.md:37/432 say `removeQueries(contactKeys.all)` and `removeQueries(todoKeys.all)`. The build removes `detail(id)`, `todoKeys.byContact(id)` and `lists()` with `id = contact.id` (see Finding 1).

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-057 | `sends one DELETE and, while it is held, disables both buttons, shows Deleting… and ignores Escape`, `keeps focus inside the dialog on Tab/Shift+Tab when focus has dropped to the body while the DELETE is held` | yes |
| AC-058 | `goes to /contacts with the deleted notice and Back does not show the contact after a 204`, `shows the loading state then the list without the contact, fetching the list twice and the contact once, after a 204` | yes for address, replace, notice and refetched list. The removal of the detail and to-dos caches is untested (Finding 1). The order "navigate, then remove" isn't pinned (Note 1) |
| AC-059 | `treats a 404 as deleted: same address, notice and refetched list without the contact` | yes |
| AC-060 | `keeps the dialog open with an alert and enabled buttons after a 500 problem / a network error` | yes. Tab from `body` after a failure (buttons enabled again) is untested (Finding 3) |

**Mutation checks** (scratch copy, `node_modules` symlinked, the delete test file). The post-response assertions were never seen failing at RED, so I checked them here:
| Mutation | Result |
|---|---|
| M1 navigate without `replace` | killed (Back test) |
| M2 remove the caches **before** `onDeleted()` | **survived** (Note 1) |
| M3 no `lists()` removal / M3b `invalidateQueries` instead of remove | killed (2 each: loading state, 2 list GETs) |
| M4 a 404 treated as failure | killed |
| M5 `retry: 1` on the mutation | killed (2, one DELETE) |
| M6 no in-dialog alert | killed (2) |
| M7 buttons stay disabled after failure | killed (2) |
| M8 `dismissible` while busy | killed |
| M9 no `preventDefault` + container focus on Tab with no enabled focusables | killed (2) |
| M10 no `tabIndex={-1}` on the container | killed (2) |
| M11 no `detail(id)` removal | **survived** (Finding 1) |
| M12 no `todoKeys.byContact(id)` removal | **survived** (Finding 1) |
| M13 / M13b `onDeleted` deferred by a microtask / `setTimeout(0)` after the removals | **survived** (Note 1) |
| M14 no notice state / M15 `/contacts?page=1` | killed (3 each) |
| M16 Cancel not disabled / M17 no `Deleting…` / M18 Delete not disabled | killed |
| M19 drop the `:disabled` filter (carried over from T-19) | killed (2) |
| M20 drop the `\|\| outside` pull-in (carried over from T-19) | **survived** (Finding 3) |

**Probes** (scratch, not committed):
1. **Uppercase route** (GUID with letters, `/contacts/0190A1B2-…`): after the 204 the cache still holds `['contacts','detail',UPPER]` (the deleted contact's data) and `['todos','contact',UPPER]`, because the keys were built from the canonical lowercase `contact.id`. The DELETE itself goes to the lowercase URL, which is fine.
2. **Notice vs `inert`:** a `MutationObserver` on the Notifications region shows that when `Contact "Ada Lovelace" deleted.` is inserted, the region still has an `[inert]` ancestor (`#root`). `ModalDialog`'s restore runs in a **passive** effect cleanup, and the commit came from a fetch resolution, not a discrete event, so the restore happens in a later task. When I changed that effect to `useLayoutEffect`, `inert` was gone by the time the observer ran, and all 19 delete and probe tests still passed. After a successful delete, focus ends on `body` (the opener is detached), which the spec doesn't forbid.
3. **Repeat failure:** with the second DELETE held, the alert is absent while it's pending (a new `mutate` resets `error`), and the second 500 mounts a new alert node, so it's re-announced. The third attempt (204) navigates. This is correct ([[notice-clear-on-start]] doesn't apply).
4. **Tab from `body` after a failure** (buttons enabled again): focus lands on `Cancel`. This is correct, but only the M20 clause guarantees it in jsdom.

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | test-writer, then implementer | web/src/features/contacts/useContacts.ts:92-93, DeleteContactDialog.tsx:22 | The cache removals don't follow plan.md:37 (`contactKeys.all`, `todoKeys.all`). They are keyed by `contact.id`, the canonical id from the API, while the page's queries are keyed by the route `:id` ([[route-id-vs-api-id]]). On an uppercase or other non-canonical GUID URL, the deleted contact's detail and to-dos stay cached for `gcTime`. Revisiting that address shows the deleted contact's details until the 404 arrives (probe 1). The T-21 amendment (plan.md:432) also assumes delete removes `contactKeys.all`/`todoKeys.all`. No test notices if either detail or to-dos removal is dropped (M11, M12). | Test: route with a letter GUID in uppercase (as in the T-11 add test). After the 204, assert that the deleted contact's detail and to-dos are no longer cached, for example by revisiting the address and seeing `Loading contact…` with no `Ada Lovelace` heading before the 404, or via `queryClient.getQueryData`. Also cover the lowercase route for M11/M12. Code: remove `contactKeys.all` and `todoKeys.all` as the plan says (independent of the key's case), or pass the route `id` into `useDeleteContact`. |
| 2 | Should-fix | test-writer, then implementer | web/src/components/ModalDialog.tsx:42 | The deleted notice is inserted into the Notifications live region while `#root` is still `inert`. The restore runs in a passive cleanup after that commit (probe 2). Screen readers generally don't announce changes in inert or hidden subtrees, and once `inert` is lifted the text is already present, so the AC-058 notice may be shown but not announced (NFR-008). | Test: a `MutationObserver` on the `Notifications` region records whether it has an `[inert]` ancestor at the moment the deleted notice appears, and the test expects `false`. Code: make the open/restore effect a `useLayoutEffect`, so `inert` is removed in the same commit that unmounts the dialog. I verified that the existing tests stay green with it. The owner still confirms the announcement in NFR-008. |
| 3 | Should-fix | test-writer | web/src/features/contacts/ContactDetailPage.delete.test.tsx (failure describe) | The T-19 review left the `\|\| outside` pull-in for T-20. The new Tab tests only cover the "no enabled focusables" branch. After a failure, the buttons are enabled again while browser focus is on `body` (Delete was disabled under it). In jsdom, where `inert` isn't enforced, only the pull-in keeps Tab inside the dialog, and dropping it passes every test (M20). | After a 500: `dropFocus()` (or blur), then `user.tab()` → `Cancel` has focus; `user.tab({ shift: true })` from `body` → `Delete` has focus. |
| 4 | Nit | test-writer (optional) | ContactDetailPage.delete.test.tsx (AC-058 two-GET test) | plan.md:403 says the "exactly one contact GET" assertion guards "navigate first, then remove". It doesn't: removing first (M2) or deferring navigation by a task (M13b) still gives one GET, because nothing re-renders the detail page in the gap. The order is correct by inspection. | Either accept it as correct by inspection (and have the documenter or planner drop the claim in plan.md:403), or force a page re-render in the gap. |

**Notes:**
1. M2/M13 are the reason for Nit 4. The code's order (`onDeleted()` first, then the removals, in one synchronous callback) matches plan.md:37 and the `tasks.md` "Done when".
2. Edge case, not a finding: if the owner uses the browser's own Back/Forward while the DELETE is pending, the hook-level `onSuccess` still navigates with `replace` to `/contacts`, replacing whatever entry they moved to. The same happens if a background contact refetch fails during the pending DELETE: the dialog unmounts (T-19 fix), and on a 204 the owner is still taken to the list with the notice. Both outcomes are acceptable, since the contact is gone.
3. NFR-008 manual check: specifically confirm that `Contact "…" deleted.` is announced (Finding 2), and that after a failed delete, Tab moves within the dialog and the alert is announced.

## T-21: 2026-12-08: APPROVE

**Checks:** In the scratch copy (`web/src` identical to the working tree, `diff -r` clean): the full web suite passed 569/569 on two plain runs and on three shuffled runs (`--sequence.shuffle`, seeds 1, 42, 9001). The three touched files had 55/55 passing and 0 MSW "without a matching request handler" lines. Lint (`oxlint`, in the repo): pass. Prettier `--check` on the 6 changed files: pass. Typecheck (`tsc -p tsconfig.app.json` and `tsconfig.node.json --noEmit`, in scratch): pass. I didn't run `npm run build` or `tsc -b` in the repo (the permission classifier denied them because they write `dist/`/build info). The orchestrator runs the official `TEST_CMD`/`LINT_CMD`/`TYPECHECK_CMD`/`BUILD_CMD`.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-008 | `ContactDetailPage.test.tsx` "keeps Contact not found, and sends no new GET, after a focus/reconnect event"; `queryClient.test.tsx` `refetchUnlessNotFound` table | yes |
| AC-018 | `ContactTodosSection.test.tsx` "keeps Contact not found after a focus/reconnect event while the to-dos query is a 404"; the same unit table | yes |

**Mutants from the tasks.md list** (scratch copy, the 3 touched files):
| Mutant | Result |
|---|---|
| M1 no predicate on `useContact` (both options) | killed (AC-008 focus and reconnect) |
| M2 no predicate on `useContactTodos` (both options) | killed (AC-018 focus and reconnect) |
| M3 / M4 `useContact`: focus only / reconnect only | killed (the other event's test) |
| M5 / M6 `useContactTodos`: focus only / reconnect only | killed (the other event's test) |
| M7 `refetchUnlessNotFound` returns `error == null` (false for any error) | killed (5 unit rows) |
| M8 returns false for any `instanceof Error` | killed (5 unit rows) |
| M9 always `true` / M10 always `false` | killed (unit + 4 page tests / unit + AC-018 page tests) |
| M11 both hooks inline `(q) => !q.state.error` instead of the shared predicate | **survived** in the full suite, 569/569 (Finding 1) |

**Probes** (scratch, not committed):
1. **Edit page, Contact not found (AC-038), then focus/reconnect:** it stays on Contact not found with 1 GET. Without the predicate on `useContact`, the probe fails. So the edit page has the same protection, as plan.md:436 says.
2. **Loaded edit form, typed value, refetch answers 404 (T-16 / AC-049), then focus/reconnect:** the form and the typed `Augusta` stay, with no alert. With the predicate, no further GET is sent (2 GETs in total); without it, a 3rd GET goes out and 404s again, with no visible difference because the query has data and v5 keeps `status: 'error'` while fetching. I think this is acceptable: the contact is gone for good (GUIDs aren't reused), a save would get the AC-044 404 path, and the only effect is one fewer pointless request.
3. **Detail page, loaded, then refetch 404 → Contact not found, then focus/reconnect:** it stays on Contact not found and no new GET is sent. Without the predicate, a GET is sent and doesn't flicker (the query has data). This matches the amendment.
4. **Detail page, first load 500 (no data), then focus/reconnect:** a 2nd GET goes out (TanStack's default is kept for non-404 errors, as the plan says). No repo test asserts this (Finding 1).
5. **Global manager state:** every new page test registers `onTestFinished` → `focusManager.setFocused(undefined)` and `onlineManager.setOnline(true)` before it triggers anything. Shuffled runs and repeated runs are green, and no stray requests are logged. With Vitest's default per-file isolation (forks), the singletons can't leak across files anyway.
6. **Explicit generics:** removing `<Contact, Error>` / `<PagedResponse<Todo>, Error>` makes `tsc` fail with `UseQueryResult<Contact, unknown>` not assignable to `UseQueryResult<Contact, Error>`. The predicate's `error: unknown` parameter makes TS infer `TError = unknown`. The explicit `Error` restores TanStack's own default (`DefaultError`), which the hooks' declared return types already promised. It doesn't hide anything: `TQueryKey` falls back to `QueryKey`, and `queryKey`/`queryFn` are still type-checked.

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | test-writer | web/src/features/contacts/ContactDetailPage.test.tsx (T-21 block) | The "false for any error" mutant is only killed through the shared function's unit table. If a hook stops using `refetchUnlessNotFound` and inlines a broader predicate (M11, `(q) => !q.state.error` in `useContact`/`useContactTodos`), the whole suite passes. The amendment's "a query that failed with anything other than a 404 keeps TanStack's default behavior" (plan.md:425) isn't checked at the page level. | Add one page test, `it.each` over focus/reconnect: the contact GET answers 500 first, then the contact. After the alert shows, fire the event and assert that a 2nd GET is recorded and the contact heading appears (as in probe 4). An equivalent to-dos-500 case in `ContactTodosSection.test.tsx` is optional. |

**Notes:**
1. Scope stayed within the amendment: `shouldRetryQuery`, `MAX_QUERY_RETRIES`, `createQueryClient()`, the page rendering rules, and T-20's delete cache rules are unchanged. There's no new dependency and no `vi.mock`.
2. This closes T-09 Should-fix 2 for focus and reconnect. Explicit `refetch`/`invalidateQueries` of a 404 query still resets it to `pending`, which plan.md:437 accepts.

## FINAL: 2026-12-08: APPROVE

**Scope:** the whole spec on `feat/005-web-contact-detail-edit-delete`, `git diff main...HEAD` (26 commits: spec, plan, harness chore, roadmap note, T-01..T-21). The working tree is clean apart from the untracked `.vscode/`, which is not part of the spec.

**Checks (run by the reviewer at HEAD 159fd62):**
- `FRONTEND_TEST_CMD`: 571 passed (571), 26 files. With `--reporter=verbose`, 0 MSW "without a matching request handler" lines.
- `BACKEND_TEST_CMD`: 649 total, 649 succeeded, 0 failed, 0 skipped.
- `LINT_CMD` (`dotnet format --verify-no-changes` + oxlint): exit 0.
- `TYPECHECK_CMD` (`tsc -b`): exit 0.
- `npm --prefix web run build`: built.
- `prettier --check web/src`: clean.

**Inspection (NFR-001, 002, 003, 005, 006; constitution §2, §5):**
- No `.skip`, `.only`, `.todo`, `xit` or `xdescribe` in `web/src`. No `vi.mock`. No test ids. The `querySelector` and `vi.spyOn(console)` uses in the NewContactPage tests are spec 004 code that this branch didn't change. The only new `querySelectorAll` is in production code (`ModalDialog.tsx:17`).
- `fetch(` appears only in `api/client.ts:129`. There's no `console.` in production code. There are no `eslint-disable`/`oxlint-disable`, `@ts-ignore` or `any`.
- `role="alert"` appears only in `components/ErrorAlert.tsx:12` (NFR-006). Every alert goes through it: list, contact load, to-dos load, add form (two), contact form (two), toggle section (two), delete dialog.
- No dependency change: `web/package.json` and the lockfile have no diff. The only change outside `web/src` and `specs/` is `.claude/harness.env` (`REVIEWER_WRITABLE` gains the reviewer memory path; chore commit 1b577b5), plus the reviewer memory, the roadmap note and ADR-0011.
- Secrets and errors: none in code, tests or logs. `ApiError` messages are fixed per status. The only `catch` blocks that don't rethrow are `useDeleteContact`'s 404 (documented as success, AC-059) and the client's existing ones. History-state notices are validated by `readNotice` and rendered as text. Route ids are `encodeURIComponent`-ed in every URL and link.

**Plan conformance (whole spec):** the detail page follows the error-first rules 1-4 through `contactLoadState`. The edit page is data first (plan.md:56-60). The to-dos section shows the form above the body (amendment 2026-12-07). The cache rules hold: create removes `contactKeys.all`; update sets the detail and removes lists; delete navigates first, then removes `contactKeys.all` and `todoKeys.all`; add invalidates without awaiting; complete/reopen does `setQueryData`, and invalidates only if a fetch for that key is in flight; a toggle 404 invalidates. `shouldRetryQuery`, `createQueryClient` and `refetchUnlessNotFound` are as in the plan, and `main.tsx` uses `createQueryClient()`. The dialog follows ADR-0011, with two recorded extensions: a layout-effect restore and a focusable container while busy. These as-built differences from the plan's wording are not behaviour problems. They go to the documenter under "Docs drift" below.

### Spec 004 test edits (constitution §2)
I checked `git diff main...HEAD` hunk by hunk on `ContactsPage.test.tsx`, `ContactsPage.search.test.tsx`, `NewContactPage.test.tsx` and `NewContactPage.validation.test.tsx`. I also checked the removed (`-`) lines in every other pre-existing test file or helper (`client.test.ts`, `App.test.tsx`, `contactFormRules.test.ts`, `contactFormErrors.test.ts`, `test/*`). Each edit maps to the approved list:

| Edit | Approval |
|---|---|
| `ContactsPage.test.tsx` main lines 160, 173; `ContactsPage.search.test.tsx` 396, 453: `queryByRole('status')` scoped to `main` | plan item 1 (Q7) |
| `ContactsPage.test.tsx` 148, 211, 253; `ContactsPage.search.test.tsx` 183: `findByRole('status')` scoped to `main`, same text assertion | plan item 2 |
| `NewContactPage.test.tsx`: `GoToListWithState`, the well-formed-state test and the 8-row state table removed, together with the `useEffect`/`useNavigate` imports (moved to `AppLayout.test.tsx` as AC-004, 9 rows) | plan item 3 |
| The five AC-045/AC-046 tests rewritten as AC-052/AC-053; `findConfirmation` scoped to the Notifications region (stricter); `renderAt` dead `ui` param dropped; helpers `NEW_ID`, `serveCreated`, `notifications()` | plan item 4 (T-07 review) |
| AC-044 retry test: pathname changed to `/contacts/${NEW_ID}`, plus `serveContact` | plan item 5 |
| Comment in `sends one POST with the trimmed values of all six fields`; padded email value unchanged | plan item 6 (comment-only case) |
| `contactFormRules.test.ts`: additions only (Nit 28 `describe.each`) | plan item 7 |
| `NewContactPage.test.tsx` AC-053 test: `findByText(/Lovelace/, { selector: 'td' })` → `findByRole('cell', { name: /Lovelace/ })` | owner-approved addition, T-06 |
| `renderCreatePage()` registers `serveContact(aContact({ id: '…ffff' }))` | owner-approved addition, T-15 |
| `ContactDetailPage.test.tsx` id-encoding filter: exact path `/api/contacts/a%3Fb` | owner-approved addition, T-08 (spec 005's own test; on main the file doesn't exist) |
| `client.test.ts` import line; `test/msw/fixtures.ts` type import; `test/renderWithProviders.tsx` `routeState`/`initialEntries` | widened imports or helpers only; no assertion removed |

The other changes in these files are additions: the AC-001, AC-051 and AC-054 describes, and new unit rows. **Nothing outside the approved list.**

### AC → test traceability roll-up
Paths are under `web/src/`. Tags were taken from the test titles added on this branch. Every AC-001..AC-061 has at least one tagged test, and each listed test was reviewed in its task as one that would fail if the behaviour broke (mutation tables in T-05..T-21).

| AC | Tests (file: title, tag omitted) |
|---|---|
| AC-001 | `ContactsPage.test.tsx`: shows each Name as a link to the contact named by its display name |
| AC-002 | `ContactDetailPage.test.tsx`: opens /contacts/{id} directly with one GET …; keeps an id that needs encoding encoded in the request path |
| AC-003 | `ContactDetailPage.test.tsx`: opens the detail page from a list name and Back restores the search and page |
| AC-004 | `App.test.tsx`: empty Notifications region outside main from first render on /contacts, /contacts/new, /nope, /contacts/{id}, /contacts/{id}/edit; `components/AppLayout.test.tsx`: well-formed notice in the region; region empty for 9 malformed states; `lib/notice.test.ts` (4) |
| AC-005 | `AppLayout.test.tsx`: clears the notice when New contact / the Contacts nav link is followed |
| AC-006 | `ContactDetailPage.test.tsx`: shows a loading status and no details, to-dos, Edit or Delete while the request is held |
| AC-007 | `ContactDetailPage.test.tsx`: six labelled fields in order; Not set for each null field, first-name-only heading; keeps the line break in Notes |
| AC-008 | `ContactDetailPage.test.tsx`: Contact not found after a 404; same for a non-GUID id; keeps Contact not found after focus/reconnect; `lib/queryClient.test.tsx` `refetchUnlessNotFound` table; `api/client.test.ts` `isNotFound` table |
| AC-009 | `ContactDetailPage.test.tsx`: alert + Try again after a 500; after a network error; alert replaces a loaded contact when a refetch fails; a 500 still refetches on focus/reconnect |
| AC-010 | `ContactDetailPage.test.tsx`: repeats the request on Try again, shows loading with no alert, then the contact |
| AC-011 | `ContactDetailPage.test.tsx`: Edit link to /contacts/{id}/edit and a Delete contact button |
| AC-012 | `features/todos/ContactTodosSection.test.tsx`: To-dos heading and one GET with page=1, pageSize=100, no status |
| AC-013 | `ContactTodosSection.test.tsx`: order returned, checkboxes named by title, due text; `todoText.test.ts` (2) |
| AC-014 | `ContactTodosSection.test.tsx`: 3 to-dos / 1 to-do / Showing 2 of 150; `todoText.test.ts` |
| AC-015 | `ContactTodosSection.test.tsx`: Loading to-dos… in main with the contact shown; loading on Try again after a failed refetch over loaded items |
| AC-016 | `ContactTodosSection.test.tsx`: No to-dos for this contact yet., no list, no count |
| AC-017 | `ContactTodosSection.test.tsx`: alert + Try again after 500 / network error; Try again repeats with loading; alert replaces a loaded list on a failed refetch |
| AC-018 | `ContactTodosSection.test.tsx`: Contact not found when the to-dos GET is a 404; keeps it after focus/reconnect; `queryClient.test.tsx` table |
| AC-019 | `ContactTodosSection.test.tsx`: due date strings unchanged under TZ Pacific/Pago_Pago and Pacific/Kiritimati (forks pool) |
| AC-020 | `ContactTodosSection.add.test.tsx`: form shown while loading / failed / empty / with items; form before the list |
| AC-021 | `ContactTodosSection.add.test.tsx`: Required. with aria-invalid, no POST, for an empty and a spaces title; `todoFormRules.test.ts` |
| AC-022 | `ContactTodosSection.add.test.tsx`: 201 characters → message, no POST; `todoFormRules.test.ts`: 200, 200 padded, 201 |
| AC-023 | `todoFormRules.test.ts`: `isValidDateOnly` accept/reject tables, badInput blank, calendar-impossible, both errors (page level: jsdom can't express partial dates; manual NFR-008 step 2) |
| AC-024 | `ContactTodosSection.add.test.tsx`: one POST with trimmed title, due date, contact id; dueDate null; `todoFormRules.test.ts` `toCreateTodoRequest` |
| AC-025 | `ContactTodosSection.add.test.tsx`: disabled Adding…, no second POST on click or Enter; button re-enabled while the reload is held |
| AC-026 | `ContactTodosSection.add.test.tsx`: clears, focuses Title, announces the returned title, refetches and lists; same while the reload is held; uppercase-GUID route |
| AC-027 | `ContactTodosSection.add.test.tsx`: 400 title/dueDate verbatim, values kept, Title focused; notes message in an alert; `todoFormErrors.test.ts` (5) |
| AC-028 | `ContactTodosSection.add.test.tsx`: contact-gone alert with Go to contacts, never the API message; `todoFormErrors.test.ts` (3) |
| AC-029 | `ContactTodosSection.add.test.tsx`: generic alert, values kept, button re-enabled for 500 / network / 400 without errors; `todoFormErrors.test.ts` |
| AC-030 | `ContactTodosSection.add.test.tsx` (10): client errors with aria-invalid/description, focus to Title, live re-check after a failed submit, nothing before the first submit, server errors and focus to Due date, re-check after a server failure, other field's server error kept |
| AC-031 | `ContactTodosSection.add.test.tsx`: server errors cleared while the second attempt is held; alert removed when a retry succeeds; alert cleared on a client-blocked resubmit |
| AC-032 | `features/todos/ContactTodosSection.toggle.test.tsx`: one complete POST, checked on 200; no second GET; a stale in-flight refetch doesn't revert; uppercase-GUID route |
| AC-033 | `ContactTodosSection.toggle.test.tsx`: one reopen POST, unchecked on 200 |
| AC-034 | `ContactTodosSection.toggle.test.tsx`: only the toggled item disabled, previous state kept; focus returns after 200 / 500; focus not pulled back if moved |
| AC-035 | `ContactTodosSection.toggle.test.tsx`: 404 on complete / reopen → alert, refetch, item dropped; focus to the alert after a keyboard toggle; again for a second 404; not pulled if moved |
| AC-036 | `ContactTodosSection.toggle.test.tsx`: try-again alert, unchecked enabled box after 500 / network error; removed when a retry succeeds; removed while a retry is pending, shown again on failure |
| AC-037 | `features/contacts/EditContactPage.test.tsx`: heading, six prefilled fields, required First name, Save, Cancel (direct and via Edit); null fields empty; `contactFormRules.test.ts` `toContactFormValues` (2) |
| AC-038 | `EditContactPage.test.tsx`: loading and no form; not found after a 404 and for a non-GUID id; alert + Try again then the form |
| AC-039 | `EditContactPage.test.tsx`: Required. / 101-character / ada@ with focus, no PUT |
| AC-040 | `EditContactPage.save.test.tsx`: one PUT with six trimmed fields and cleared Company null; one PUT when unchanged; `contactFormRules.test.ts` (trims incl. padded Email; blanks → null; Nit 28 rows); `client.test.ts` apiPut |
| AC-041 | `EditContactPage.save.test.tsx`: disabled Saving…, no second PUT on click or Enter |
| AC-042 | `EditContactPage.save.test.tsx`: field messages verbatim; unknown key in an alert; only the edited field's error removed; `contactFormErrors.test.ts`; `client.test.ts` |
| AC-043 | `EditContactPage.save.test.tsx`: duplicate under Email, Email focused, values kept; `contactFormErrors.test.ts`; `client.test.ts` |
| AC-044 | `EditContactPage.save.test.tsx`: contact-gone alert with Go to contacts, values kept; `contactFormErrors.test.ts` |
| AC-045 | `EditContactPage.save.test.tsx`: save-failed alert for 500 / network / 400 without errors, Save enabled; `contactFormErrors.test.ts` (create mode unchanged) |
| AC-046 | `EditContactPage.save.test.tsx`: duplicate cleared while the second attempt is held; no alert after a retry succeeds after a 404; old alert cleared after a 500 and after a 404 on a client-blocked resubmit |
| AC-047 | `EditContactPage.save.test.tsx`: replaces the edit page with the detail page, announced, showing the saved values at once (held follow-up GET, goBack) |
| AC-048 | `EditContactPage.save.test.tsx`: list fetched again after a save, loading rather than a stale table |
| AC-049 | `EditContactPage.test.tsx`: typed values kept when a refetch returns other values; kept when the refetch fails with 500 / 404 |
| AC-050 | `EditContactPage.test.tsx`: Cancel goes to the detail page with no PUT, unchanged and edited |
| AC-051 | `NewContactPage.test.tsx`: Cancel disabled while the POST is held, no navigation; re-enabled after a 500; `EditContactPage.save.test.tsx`: Cancel aria-disabled while the PUT is held |
| AC-052 | `NewContactPage.test.tsx`: navigates to the new contact's page with replace, full-name notice; first-name-only; no notice before create; none while the POST is held |
| AC-053 | `NewContactPage.test.tsx`: list fetched again after a create, loading rather than a stale table |
| AC-054 | `NewContactPage.validation.test.tsx`: type="email" textbox; ada@ shows the app message, nothing sent; `EditContactPage.test.tsx`: type="email" textbox |
| AC-055 | `ContactDetailPage.delete.test.tsx`: named, described dialog, Cancel focused, no DELETE |
| AC-056 | `ContactDetailPage.delete.test.tsx`: Cancel / Escape close, no DELETE, focus back to Delete contact; dialog doesn't reopen after a failed refetch + Try again |
| AC-057 | `ContactDetailPage.delete.test.tsx`: one DELETE, both buttons disabled, Deleting…, Escape ignored; Tab/Shift+Tab stay inside when focus dropped to body; `client.test.ts` apiDelete |
| AC-058 | `ContactDetailPage.delete.test.tsx`: /contacts with notice, Back doesn't show the contact; loading then the list without the contact, 2 list GETs and 1 contact GET; no cached detail/to-dos for lowercase and uppercase routes; notice inserted after inert is lifted; `client.test.ts` 204 rule |
| AC-059 | `ContactDetailPage.delete.test.tsx`: a 404 treated as deleted; `client.test.ts` apiDelete 404 |
| AC-060 | `ContactDetailPage.delete.test.tsx`: dialog stays open with an alert and enabled buttons after 500 / network error; Tab/Shift+Tab stay inside after a 500 |
| AC-061 | `lib/queryClient.test.tsx`: never retries 4xx; retries once otherwise; default options; component: one GET for 404 and 400; 500 then 200 shows the table; two 500s → two GETs |

| NFR | Evidence |
|---|---|
| NFR-001 | All page tests render `<App />` through `renderWithProviders`; HTTP only through MSW; ProblemDetails from `test/msw/problems.ts`; no `vi.mock` |
| NFR-002 | Role, label and text queries only (inspection above) |
| NFR-003 | `fetch(` only in `api/client.ts`; every hook uses `apiGet/apiPost/apiPut/apiDelete` with relative `/api/` paths (the client rejects anything else) |
| NFR-004 | Checks above (lint, typecheck, frontend tests, build; backend 649/649) |
| NFR-005 | No `console.`; `client.test.ts` keeps request values out of a failed `apiPut` message |
| NFR-006 | One `role="alert"` in `ErrorAlert.tsx` with one CSS module; visual check in NFR-008 step 9 |
| NFR-007 | `ContactDetailPage.delete.test.tsx` (7 tagged tests: wrap, inert siblings and their restore, focus while busy, after failure, notice not inert); real-browser check in NFR-008 step 7 |
| NFR-008 | Manual; checklist below (not a CI gate) |

### NFR-008 manual checklist (owner, against `DEV_API_CMD` + `DEV_WEB_CMD`; record pass/fail here)
The `tasks.md` FINAL list (steps 1-8) is complete for what the spec names. Below it is merged with the extra steps the task reviews asked for (T-10, T-14, T-15, T-19, T-20). The planner or documenter should copy the added steps into `tasks.md` so the two stay the same.

1. **Create:** create a contact. You land on its page, and `Contact "…" created.` shows above the page content.
2. **Add to-dos:** add one to-do with a due date and one without. Type a partial due date (only the month, for example) and submit: `Must be a valid date in YYYY-MM-DD format.` shows under Due date, no browser bubble appears, and nothing is sent (Network tab). After a successful add, Title is empty and focused.
3. **Complete and reopen:** complete and reopen a to-do. Done to-dos look different (struck through or muted). **Keyboard:** Tab to a checkbox and press Space. After the response, focus is back on that checkbox, and the next Space toggles it again. **Gone:** delete a to-do through the API (`DELETE /api/todos/{id}`), then press Space on it. `This to-do no longer exists.` is announced and takes focus, Tab doesn't stop on the alert, and the item disappears.
4. **Edit:** clear a field and save; it shows `Not set`. Save another contact's email; `A contact with this email already exists.` shows under Email. **Email (T-15):** type `  ada@example.com  ` with spaces around it, save, and confirm the stored email has no spaces (detail page and `GET /api/contacts/{id}`). Type `ada@` and save: the app's `Must be a valid email address.` shows under Email, no browser validation bubble appears, and nothing is sent. Repeat both on the create page.
5. **Cancel while saving (AC-051):** throttle the network (DevTools, Slow 3G) and save. Cancel looks muted (grey, no underline, not-allowed cursor), and clicking it or pressing Enter on it doesn't leave the page.
6. **Delete:** delete a contact that has to-dos. Then `GET /api/todos` (or each to-do by id) shows those to-dos with `contactId: null`.
7. **Dialog in a real browser (NFR-007):** the screen reader announces the dialog's name and description, and focus starts on Cancel. Tab and Shift+Tab wrap inside the dialog. Mouse clicks on the page behind it do nothing. Escape closes it, and focus returns to `Delete contact`. With throttling, while `Deleting…` shows, Escape does nothing and Tab stays in the dialog. With the API stopped, Delete shows `The contact couldn't be deleted. Try again.` inside the dialog, the alert is announced, the buttons re-enable, and Tab moves within the dialog. Also note whether the overlay covers everything and whether the background scrolls (T-19 note, not required).
8. **Screen reader announcements:** the created, updated, **deleted** (T-20: confirm it is announced, not only shown) and to-do-added notices are announced. Add two to-dos with the same title one after the other: the second notice is announced again. Error alerts are announced when they appear (an add failure, a toggle failure, a save failure).
9. **Alerts look alike (NFR-006):** stop the API and load the list, a contact, and a contact's to-dos, then try a save, an add, a toggle and a delete. Every error alert has the same colour and spacing.
10. *(Optional)* With the API stopped, a failed contact load shows its error after about 1 s (one retry). An unknown id shows `Contact not found` at once (no retry).

### Deferred nits: classification
| Item | Classification | Reason and action |
|---|---|---|
| (a) T-14: `ContactTodosSection.tsx:71` `onSuccess: () => onNotice(null)` can hide another item's failure | **Follow-up** (Should-fix, not blocking) | It only matters when two toggles overlap and one fails while the other is pending. AC-036's alert is shown and then removed by an unrelated success. The checkbox still shows the true state, so nothing is lost. No AC covers concurrent toggles (plan.md:409 accepts "only the latest failure shows"). The line is now redundant except in that harmful case. Fix it test-first when spec 006 reuses `TodoItem`/the section: the test-writer adds a "B fails while A is pending, then A succeeds → B's alert stays" test, and the implementer drops the success clear. Log it in the roadmap. |
| (b) T-15: NFR-008 email steps | **Resolved here** | Added as steps 4 and 5 of the checklist above. The planner or documenter mirrors them into `tasks.md` FINAL. |
| (c) T-17: plan wording on hook-level `onSuccess` for update; uppercase-GUID save test | **Document** (wording) + **follow-up** (test) | plan.md:36 and :202 should describe the as-built split: `setQueryData` + `removeQueries(lists)` in the hook's `onSuccess`, and navigate in the page's per-call `onSuccess`. The test is optional. The code keys by the route `id` (`useContacts.ts:69`), which is correct by inspection. It can be added cheaply in spec 006 or a test chore. |
| (d) T-20: plan.md:403 overstates the one-GET test; delete cache work is in a hook-level `onSuccess` | **Document** | plan.md:403 should say the order "navigate, then remove" is checked by inspection: `removeQueries` doesn't notify observers, so the one-GET assertion can't see the order. plan.md:37, 199-202 should show `useDeleteContact(id, onDeleted)` with the removals in the hook's `onSuccess` (still one synchronous callback, and it still runs if the dialog unmounts mid-request). |
| (e) The client's POST sends `Content-Type: application/json` with no body (complete/reopen) | **Document** (already recorded at plan.md:222) + **follow-up** | It's harmless with this API: complete/reopen handlers ignore the body (architecture.md:92). A stricter server or proxy could reject it. Follow-up: in `client.ts`, set `Content-Type` and `body` only when `body !== undefined`, test-first (a `client.test.ts` row: `apiPost(path, undefined)` sends no `Content-Type`). Good to do before spec 006 adds more bodiless POSTs. |

Other open optional nits from the task reviews, all carried as follow-ups, none blocking: the `encodeURIComponent` tests for list links, create navigation and the to-dos path (T-06 Nit 1, T-07 Nit 2, T-08 Nit 3); T-01 nits (a non-ApiError 404 row; `undefined as T` on a 204 POST/PUT); T-03 Nit 1 (assert the notice before the click) and Nit 3 (no re-announce test); T-07 Nit 1 (Cher test pathname); T-18 Nit 2 (type a value before Save in the AC-044/045 tests); T-09 note (`Loading to-dos…` has no class).

### Docs drift for /document
- **`specs/005-…/spec.md`:** Status → Done. Fill in "Implementation notes".
- **`specs/005-…/plan.md`, as built** (wording only; the behaviour was reviewed):
  - :36 and :202: update cache split between the hook and the page (item c).
  - :37 and :199-202: `useDeleteContact(id, onDeleted)`, with the removals in the hook-level `onSuccess` (item d).
  - :403: the order is checked by inspection (item d).
  - :292: `TodoItemProps` is `{ todo, contactId, outcome: SetTodoDoneOutcome }` with `onStart/onSuccess/onFailure(gone)`, not `onStart/onGone/onFailed`.
  - :76: the section notice is also cleared on success (item a), until the follow-up lands.
  - The edit and detail pages share `contactLoadState` (`ContactLoadState.tsx`).
- **ADR-0011:** add an implementation note. The open/restore is a `useLayoutEffect`, so `inert` is lifted in the commit that unmounts the dialog; otherwise a notice inserted in that commit lands in an inert live region (T-20). The dialog container has `tabIndex={-1}` and takes focus when Tab finds no enabled control (busy). Tab from outside the dialog is pulled in. `FOCUSABLE` doesn't exclude hidden elements (relevant if spec 006 reuses it with richer content).
- **`specs/004-…/spec.md`:** mark AC-045/AC-046 as superseded by spec 005 AC-052/AC-053.
- **`docs/conventions.md`** (Frontend): the items in plan.md:445: `isNotFound`, `apiPut/apiDelete`, 204 → `undefined`, notices in history state plus the shell's Notifications region (`noticeState`, `readNotice`, `useNoticeHere`), `ErrorAlert` for every alert, `ModalDialog`, the query key shape, `createQueryClient` with `shouldRetryQuery` and `refetchUnlessNotFound`, the `features/todos/` layout. Also: hook-level `onSuccess` must not return a promise (or must `void` it) so success UI isn't held by a refetch; key cache writes by the **route** id, not the API's id. Frontend tests: `routeState`, `aTodo/todosPage`, `serveContact`, the default to-dos handler, scope `status` queries to `main`, the TZ `it.each` (needs Vitest's default `forks` pool), `focusManager`/`onlineManager` with `onTestFinished` restore, and `onUnhandledRequest: 'error'` only logging (grep verbose output for "without a matching request handler").
- **`docs/architecture.md`:** routes `/contacts/:id` and `/contacts/:id/edit`; the detail and edit pages; `features/todos/`; `lib/queryClient.ts`; the shell Notifications region; `ErrorAlert`/`ModalDialog`.
- **`docs/roadmap.md`:**
  - Row 005 → Done.
  - Remove the "TanStack Query retry policy" follow-up (absorbed by AC-061).
  - Add follow-ups: (a) the toggle success clear; (e) `Content-Type` without a body; the optional test nits above.
  - Update the "Harness hardening" row: `REVIEWER_WRITABLE` now includes `.claude/agent-memory/reviewer/*` (chore 1b577b5), so the remaining question is only how T-03 wrote there before that change.
- **`CHANGELOG.md`:** a spec 005 entry. Mention that create now lands on the new contact's page (a spec 004 behaviour change) and the app-wide retry policy.
- **Traceability caveat for docs:** AC IDs restart per spec, so `NewContactPage.test.tsx` holds spec 004 tags (for example `[AC-038]`, `[AC-044]`) next to spec 005 tags (`[AC-051]`, `[AC-052]`). Grepping an AC ID across files is ambiguous. Consider a convention (for example a spec prefix in the describe title) in `docs/conventions.md`. Not a finding for this spec.

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix (follow-up) | test-writer, then implementer | web/src/features/todos/ContactTodosSection.tsx:71 | Deferred item (a): the success clear can hide another item's failure alert. | As in the table above, when spec 006 touches the section. |
| 2 | Nit (follow-up) | test-writer, then implementer | web/src/api/client.ts:122-125 | Deferred item (e): `Content-Type: application/json` is sent with no body. | As in the table above. |
| 3 | Nit | documenter | plan.md:36, 37, 76, 199-202, 292, 403; ADR-0011; tasks.md FINAL | Plan and ADR wording differs from the as-built code (items c and d, `TodoItemProps`, the layout effect), and the NFR-008 list in tasks.md lacks the steps added above. | Update during /document. |

No Blocking findings. The owner's NFR-008 manual check is still outstanding and should be recorded in this file before the spec is marked Done.

## T-22: 2026-12-09: APPROVE

Scope: AC-023 as amended by the owner on 2026-12-09 (client-side Due date message `Must be a valid date.`). Reviewed the uncommitted diff: `spec.md`, `tasks.md`, `web/src/lib/validationMessages.ts`, `web/src/features/todos/todoFormRules.test.ts`, `web/src/features/todos/ContactTodosSection.add.test.tsx`.

**Checks:** web tests pass (572/572, was 571; +1 new) · web lint pass (oxlint) · typecheck pass (`tsc -b`). Backend not touched (no `src/` or `tests/` changes), so `dotnet test` / `dotnet format` were not re-run.

**AC coverage:**
| AC | Test(s) | Adequate? |
|---|---|---|
| AC-023 | `todoFormRules.test.ts`: `INVALID_DATE` now `Must be a valid date.` (badInput blank, calendar-impossible, both-errors cases); `ContactTodosSection.add.test.tsx:126` new page-level test: incomplete entry (stubbed `validity.badInput`) shows `Must be a valid date.` as Due date's description, `aria-invalid`, no `YYYY-MM-DD` anywhere in the body, no POST | yes. Reverting `INVALID_DATE` fails both files (`findByText` is an exact full-string match, plus the body `YYYY-MM-DD` check). Removing the stub makes the form submit (blank date, no badInput) and the test fails on the POST count, so the stub is load-bearing and exercises the real `fieldRefs.current.dueDate.validity.badInput` read in `AddTodoForm.tsx:43`. |
| AC-023 (server verbatim) | `ContactTodosSection.add.test.tsx:399, 497, 517, 600` and `todoFormErrors.test.ts:30-36` keep the real API text `Must be a valid date in YYYY-MM-DD format.` (matches `src/MicroCrm.Api/Features/Todos/TodoInput.cs:47`) | yes, and stronger than before: client and server texts now differ, so these tests now prove the server message is shown verbatim rather than coincidentally matching the client text. |

Verified:
- Production change is one constant (`validationMessages.ts:10`); the only consumer is `todoFormRules.ts:44,46`. Contacts forms don't use `INVALID_DATE`.
- The new text follows ADR-0006 style (sentence case, ends with a period, no field name).
- No test was weakened or removed; the only edits to existing tests are the `INVALID_DATE` constant (spec change, owner-approved). The four `dueMessage` constants in `ContactTodosSection.add.test.tsx` are MSW server fixtures and were correctly left unchanged.
- The `Object.defineProperty(due, 'validity', …)` stub is `configurable`, on the instance only, and the element is discarded at unmount, so it can't leak into other tests. Only `badInput` is read by the code under test.
- Spec amendment is recorded (Amended line, Messages list, AC-023, NFR-008); tasks.md NFR-008 step 2 and the traceability row are updated.

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Nit | planner / documenter | specs/005-web-contact-detail-edit-delete/tasks.md (T-22, first Tests bullet) | Says to change "the four `dueMessage` constants in `T/ContactTodosSection.add.test.tsx`", but those four are server 400 fixtures that must keep the API text (as the next bullet and AC-023's amendment say). The test-writer did the right thing; the task text is self-contradictory. Also T-22 is still `[~]`. | Reword to "leave the four server-fixture `dueMessage` constants unchanged" and tick T-22 when committed. |
| 2 | Should-fix (docs follow-up) | documenter | CHANGELOG.md:12 | The spec 005 entry says an incomplete date is rejected with `Must be a valid date in YYYY-MM-DD format.`, which is now wrong for the client. | Change to `Must be a valid date.` (note the API message is unchanged). |
| 3 | Should-fix (docs follow-up) | documenter | docs/conventions.md:74; docs/adr/0006-validation-message-style.md (Consequences) | conventions.md describes `lib/validationMessages.ts` as "the ADR-0006 texts, once"; the web client's date text now intentionally differs from the ADR-0006 canonical API message. ADR-0006's table is the API contract and stays as is. | Add a note in ADR-0006 Consequences (amendment 2026-12-09, spec 005 T-22) and in conventions.md Frontend: the web client's own date check says `Must be a valid date.` because the native picker shows the locale format; server messages are still shown verbatim. conventions.md:19 (API Errors row) and ADR-0007 stay unchanged. |
| 4 | Nit (docs follow-up) | documenter | specs/005-web-contact-detail-edit-delete/plan.md:263; this file's T-10/FINAL AC-023 rows (e.g. line 992) | The plan snippet shows the old `INVALID_DATE` value; the earlier AC-023 coverage rows say page-level coverage isn't possible in jsdom, which T-22's stub now provides for the message. | As-built note in plan.md; no edit to earlier review sections needed. |

No Blocking findings. NFR-008 step 2 (real browser, partial date) still needs the owner's manual check with the new text.

## NFR-008 owner manual check: 2026-12-09: PASS

**Setup:** `DEV_API_CMD` and `DEV_WEB_CMD` against the real API, in a real browser, with VoiceOver (macOS) for the screen-reader steps. The owner ran the 10-step checklist (FINAL section above and `tasks.md` FINAL) and reported all steps as passing. Direct API calls (steps 3, 4 and 6) were made with `curl` against `http://localhost:5080`.

**Finding during the first run (step 2), fixed before the rerun:** the native date picker shows the browser's locale format (mm/dd/yyyy for the owner), so the client message `Must be a valid date in YYYY-MM-DD format.` named a format the owner never sees. With the owner's approval, AC-023 was amended and the client message changed to `Must be a valid date.` (T-22, commits fa72475 and a96724f; review APPROVE above). The rerun of step 2 shows the new message.

| Step | Result |
|---|---|
| 1. Create | pass |
| 2. Add to-dos (partial due date shows `Must be a valid date.`, no bubble, nothing sent; Title focused after add) | pass (after T-22) |
| 3. Complete and reopen, keyboard, to-do gone | pass |
| 4. Edit, 409 duplicate email, email trimming and `ada@` on edit and create | pass |
| 5. Cancel while saving | pass |
| 6. Delete keeps the to-dos with `contactId: null` | pass |
| 7. Dialog in a real browser (NFR-007) | pass |
| 8. Screen reader announcements | pass |
| 9. Alerts look alike (NFR-006) | pass |
| 10. Retry timing (optional) | pass |

Spec 005 is **Done**.
