# 005: Web: contact detail, edit, delete, and that contact's to-dos: Tasks

Legend: `[ ]` todo · `[~]` in progress · `[x]` done
Each task is one red → green → refactor cycle and leaves the suite green. Every task is **web-side only**:
- Run a single file with `TEST_ONE_FRONTEND_CMD`.
- Run the suite with `FRONTEND_TEST_CMD`.
- Every task's evidence also includes `LINT_CMD`, `TYPECHECK_CMD`, and `BUILD_CMD` (NFR-004). The backend is untouched; FINAL runs the full `TEST_CMD`.

Paths below are relative to `web/src/`. `C/` = `web/src/features/contacts/`, `T/` = `web/src/features/todos/`.

**Read the plan first.** `plan.md` defines the signatures, query keys and cache rules, rendering rules, exact UI text and roles, form behavior, the dialog technique (ADR-0011), and the test utility changes these tasks rely on. Test names end with the AC ID, for example `it('shows Not set for each null field [AC-007]')`.

**Test rules (NFR-001, NFR-002):**
- Page tests render `<App />` through `renderWithProviders(<App />, { route, routeState? })`.
- HTTP is mocked only with MSW, through `server.use(...)` per test, with ProblemDetails bodies from `test/msw/problems.ts`. No `vi.mock` of modules or hooks, no `fetch` mocks.
- Queries go by role, label, or text only. A loading `status` is queried inside `main` (`within(screen.getByRole('main'))`), a notice inside the `status` named `Notifications`.
- "SHALL NOT send" assertions use `recordRequests()`. `onUnhandledRequest: 'error'` stays on.

**Guard tests.** A guard is a test expected to **pass at RED**, because an earlier task already produces the behavior. Guards are listed under their task. The test-writer reports guards in the RED evidence, separately from the failing tests. Every task has at least one test that fails for the right reason.

**Spec 004 test changes.** Only the changes listed in the plan ("Spec 004 test changes", items 1 to 7) and repeated under T-03, T-07, T-15 and T-17 are allowed, by test name. Any other spec 004 test that fails is a regression to fix in production code, not a test to edit. The owner confirmed Q7 and Q8 as spec changes; items 2 and 5 are direct consequences raised at plan approval.

**Minimal implementation.** Implementers add only what the task's failing tests demand. In particular:
- No to-dos request before T-08; no add form before T-10; no checkbox `onChange` before T-13.
- No edit route before T-16; no PUT before T-17.
- No dialog before T-19; no DELETE before T-20.
- No `console.*` anywhere (NFR-005). No `fetch` outside `api/client.ts` (NFR-003).
- Every new `role="alert"` is rendered by `ErrorAlert` (from T-05 on).

**Dependency.** None. Any new package means stop and report `BLOCKED` (constitution §5; ADR-0011).

---

- [x] T-01: API client: PUT, DELETE, empty 204, `isNotFound` — done 2026-12-07: apiPut, apiDelete, 204 → undefined, isNotFound; 12 client tests; review APPROVE, should-fix applied (AC retags); nits deferred (non-ApiError 404 row, `undefined as T` on 204 POST/PUT)
  - **ACs:** foundation for AC-008, AC-018, AC-035, AC-040, AC-044, AC-057, AC-058, AC-059; NFR-003, NFR-005
  - **Depends on:** none
  - **Tests (test-writer):** `api/client.test.ts` (extended):
    - `apiPut` sends method `PUT` with a JSON body and `Content-Type: application/json` to the relative URL and returns the parsed 200 body.
    - `apiPut` rejects a 409 as `kind: 'conflict'` and a 400 with `errors` as `kind: 'validation'` (same rules as POST).
    - `apiDelete` sends method `DELETE` with no body and no `Content-Type`, and resolves with `undefined` for a 204 with an empty body.
    - A 204 from `apiPost` also resolves with `undefined` (the rule is per status, not per method).
    - `apiDelete` rejects a 404 problem with an `ApiError` of `kind: 'unexpected'`, `status: 404`, and `isNotFound(error)` is `true`.
    - `isNotFound` is `false` for a 500 `ApiError`, a 400 `ApiError`, an `ApiError` with `status: null`, a plain `Error`, and `undefined`.
    - NFR-005: a failed `apiPut` whose body contains `ada@example.com` has a message that doesn't contain it.
    - Existing tests unchanged (in particular `rejects a 404 problem as kind unexpected with its status [AC-043]`).
  - **Likely source files:** `api/client.ts`
  - **Done when:** the tests pass with the plan's signatures; the suite, lint, typecheck, and build are green.

- [x] T-02: App-wide query retry policy — done 2026-12-07: lib/queryClient.ts (shouldRetryQuery, createQueryClient), main.tsx uses it; 15 tests; review APPROVE, should-fix applied (explicit 10 s timeouts on real-time tests)
  - **ACs:** AC-061
  - **Depends on:** T-01
  - **Tests (test-writer):** `lib/queryClient.test.tsx` (new):
    - `shouldRetryQuery(0, e)` is `false` for `ApiError`s with status 400, 404, 409, 422, and 499 [AC-061].
    - `shouldRetryQuery(0, e)` is `true` and `shouldRetryQuery(1, e)` is `false` for `ApiError`s with status 500 and 502, an `ApiError` with `status: null`, a `TypeError`, and a plain `Error` [AC-061].
    - `createQueryClient().getDefaultOptions().queries?.retry` is `shouldRetryQuery`, and `getDefaultOptions().mutations?.retry` is `undefined` (TanStack's no-retry default for mutations) [AC-061].
    - Component, with `queryClient: createQueryClient()` at `/contacts`: a 404 problem, and separately a 400 problem, for `GET /api/contacts` → the `Couldn't load contacts.` alert, and after a 1.5 s settle exactly **one** list GET is recorded [AC-061].
    - Same setup: the first GET answers 500 and the second 200 → the table shows (`findByRole(..., { timeout: 3000 })`) and exactly two GETs are recorded [AC-061].
    - Same setup: every GET answers 500 → the alert shows, and after a further settle exactly two GETs are recorded [AC-061].
  - **Likely source files:** `lib/queryClient.ts`, `main.tsx`
  - **Done when:** the tests pass; `main.tsx` uses `createQueryClient()`; `renderWithProviders` still defaults to `retry: false`. The suite, lint, typecheck, and build are green.

- [x] T-03: Notifications region in the shell; notices travel in history state — done 2026-12-07: Notifications region in AppLayout, lib/notice.ts, create notice via history state; spec 004 Q7 narrowing + moved state table; review APPROVE (nits deferred: pre-click notice assert, unused renderAt ui param, re-announce test)
  - **ACs:** AC-004, AC-005 (create notice still lands on the list until T-07)
  - **Depends on:** T-01
  - **Tests (test-writer):**
    - `test/renderWithProviders.tsx` (modified): `routeState` option; `test/renderWithProviders.test.tsx` (extended): the state is readable through `getLocation().state`.
    - `lib/notice.test.ts` (new): `noticeState('x')` is `{ notice: 'x' }`; `readNotice` returns the string for `{ notice: 'Hi.' }` and `null` for a string, a number, `null`, `undefined`, `{}`, an array, `{ notice: 5 }`, `{ notice: null }`, `{ notice: { a: 1 } }`, and `{ notice: '' }` [AC-004].
    - `App.test.tsx` (extended): on `/contacts`, `/contacts/new`, and `/nope`, a `status` named `Notifications` exists synchronously after render (no `await`) and is empty, and it is not inside `main` [AC-004].
    - `components/AppLayout.test.tsx` (new):
      - At `/contacts` with `routeState: { notice: 'Contact "Ada Lovelace" created.' }`, the text is inside the `Notifications` region [AC-004].
      - **Rewritten from spec 004** (plan item 3): `shows the confirmation for well-formed state (proves the harness) [AC-045]` and the `shows no confirmation and still renders the list for %s as state [AC-045]` table, removed from `C/NewContactPage.test.tsx`, become `shows a well-formed notice in the Notifications region [AC-004]` and `leaves the region empty and still renders the list for %s as state [AC-004]` here, with the same eight malformed states plus `{ notice: '' }`, using `routeState`.
      - From that state, clicking the `New contact` link, and separately the `Contacts` nav link after first navigating to `/contacts/new`, leaves the region empty [AC-005].
    - `C/NewContactPage.test.tsx`: the AC-045 tests that remain until T-07 keep passing (guards: `findConfirmation` looks for the closest `[role="status"]`, which the region provides).
    - **Spec 004 test changes** (plan items 1 and 2; no other edits):
      - `C/ContactsPage.test.tsx` lines 160 and 173 and `C/ContactsPage.search.test.tsx` lines 396 and 453: `screen.queryByRole('status')` → `within(screen.getByRole('main')).queryByRole('status')` (Q7).
      - `C/ContactsPage.test.tsx` lines 148, 211, 253 and `C/ContactsPage.search.test.tsx` line 183: `screen.findByRole('status')` → `within(screen.getByRole('main')).findByRole('status')`, assertion text unchanged.
  - **Likely source files:** `lib/notice.ts`, `components/AppLayout.tsx` (+ `.module.css`), `C/contactNotices.ts` (`createdNotice`), `C/NewContactPage.tsx` (navigate state → `noticeState(createdNotice(name))`), `C/ContactsPage.tsx` (own status paragraph and `readCreatedContactName` removed)
  - **Done when:** the ACs pass; the region is a single element in `AppLayout` between header and `main`, keyed notice paragraph by `location.key`; no other `role="status"` notice remains in `ContactsPage`. The suite, lint, typecheck, and build are green.

- [x] T-04: Detail page: route, contact details, Edit link, Delete button — done 2026-12-07: /contacts/:id route, ContactDetailPage + ContactDetails, useContact, keys list/detail, Todo type, to-dos MSW default + fixtures; 7 tests; review APPROVE, should-fix applied (dt aria-label dropped, Notes term found by text); nits deferred (detail-row guard, id-encoding test → T-05, pre-wrap vs pre-line, shared CSS module)
  - **ACs:** AC-002, AC-006, AC-007, AC-011; AC-004 (detail route row)
  - **Depends on:** T-03
  - **Tests (test-writer):**
    - `test/msw/handlers.ts` (modified): default `GET /api/contacts/:id/todos` (empty page echoing `page`/`pageSize`), added now so later tasks don't break these tests.
    - `test/msw/fixtures.ts` (modified): `aTodo`, `todosPage`. Optional `test/msw/contactHandlers.ts` with `serveContact`.
    - `C/ContactDetailPage.test.tsx` (new):
      - Opening `/contacts/{id}` directly sends exactly one `GET /api/contacts/{id}` and shows a level-1 heading `Ada Lovelace` [AC-002].
      - While that GET is held: `Loading contact…` is a `status` inside `main`; no `Ada Lovelace` heading, no `First name` term, no `To-dos` heading, no `Edit` link, no `Delete contact` button. After release, the heading shows [AC-006].
      - Terms `First name`, `Last name`, `Email`, `Phone`, `Company`, `Notes` in that order, each followed by its value. A contact with `lastName`, `email`, `phone`, `company`, `notes` all `null` shows `Not set` five times and the heading `Ada` (first name alone) [AC-007].
      - Notes `'Line one\nLine two'` is shown with its line break preserved (the definition's `textContent` equals the value) [AC-007].
      - An `Edit` link with `href` `/contacts/{id}/edit` and a `Delete contact` button [AC-011].
    - `App.test.tsx` (extended): the `Notifications` region is present at first render on `/contacts/{id}` too [AC-004].
  - **Likely source files:** `App.tsx`, `C/ContactDetailPage.tsx` (+ `.module.css`), `C/ContactDetails.tsx`, `C/useContacts.ts` (`useContact`, key shape change), `api/types.ts`
  - **Done when:** the ACs pass; the list key is `['contacts', 'list', params]` and all spec 004 list tests are still green; the `Delete contact` button exists but opens nothing yet. The suite, lint, typecheck, and build are green.

- [x] T-05: Detail page: not found, load error and Try again; one shared error alert — done 2026-12-07: ContactNotFound, error alert + Try again (isError), shared ErrorAlert for every alert incl. spec 004 list and form; 7 tests; review APPROVE after 1 fix cycle (refetch-failure showed stale contact)
  - **ACs:** AC-008, AC-009, AC-010; NFR-006
  - **Depends on:** T-04
  - **Tests (test-writer):** `C/ContactDetailPage.test.tsx` (extended):
    - A 404 problem shows the level-1 heading `Contact not found` and a `Go to contacts` link to `/contacts`; no `alert`, no `To-dos` heading, no `Edit` link, no `Delete contact` button; and no to-dos request is recorded [AC-008].
    - `/contacts/not-a-guid` (handler answers 404 for that path) shows the same state [AC-008].
    - A 500 problem, and separately a network error, show an `alert` with `Couldn't load this contact.` and a `Try again` button; no contact heading or `To-dos` heading [AC-009].
    - `Try again` after a 500: a second GET for the same id; while it's held, `Loading contact…` shows and the alert is gone; when it succeeds, the heading replaces the error [AC-010].
  - **Refactor (NFR-006):** add `components/ErrorAlert.tsx` (+ `.module.css`: error colour, `margin: 1rem 0`, no inner paragraph margins) and render every `role="alert"` through it, including spec 004's list alert (`C/ContactsPage.tsx`) and form alert (`C/ContactForm.tsx`). Spec 004 alert tests are guards for this refactor.
  - **Likely source files:** `C/ContactDetailPage.tsx`, `C/ContactNotFound.tsx`, `components/ErrorAlert.tsx` (+ `.module.css`), `C/ContactsPage.tsx`, `C/ContactForm.tsx`
  - **Done when:** the ACs pass; `grep -rn 'role="alert"' web/src --include='*.tsx'` outside tests finds only `ErrorAlert.tsx`. The suite, lint, typecheck, and build are green.

- [x] T-06: List names open the detail page; Back restores the list — done 2026-12-07: Name cell is a Link to /contacts/{id}; 2 tests; owner-approved spec 004 edit NewContactPage.test.tsx:334 (findByText td → findByRole cell); review APPROVE (nit deferred: href encoding test)
  - **ACs:** AC-001, AC-003
  - **Depends on:** T-04
  - **Tests (test-writer):**
    - `C/ContactsPage.test.tsx` (extended): each row's Name cell contains a `link` whose accessible name is the display name (`Ada Lovelace`, and `Cher` for a first-name-only contact) and whose `href` is `/contacts/{id}` [AC-001].
    - `C/ContactDetailPage.test.tsx` (extended): from `/contacts?search=ada&page=2`, clicking `Ada Lovelace` lands on `/contacts/{id}` showing the heading; `goBack()` shows `/contacts?search=ada&page=2` with `ada` in the search box and `Page 2 of 3` [AC-003] (expected guard once the link exists).
  - **Likely source files:** `C/ContactsTable.tsx`
  - **Done when:** the ACs pass; spec 004 table tests (cell text, column order) still pass unchanged. The suite, lint, typecheck, and build are green.

- [x] T-07: Create lands on the new contact's page; the list is fetched again — done 2026-12-07: create navigates (replace) to /contacts/{id} with the created notice; spec 004 AC-045/AC-046 tests rewritten as AC-052/AC-053 (plan items 4–5) + AC-044 pathname; review APPROVE (nits deferred: Cher test pathname, encoding test)
  - **ACs:** AC-052, AC-053
  - **Depends on:** T-03, T-04
  - **Tests (test-writer):** `C/NewContactPage.test.tsx` (rewritten tests, plan items 4 and 5; nothing else in the file changes):
    - `returns to /contacts with no search or page and confirms the new contact by full name` → `navigates to the new contact's page, replacing the create page, and announces it by full name [AC-052]`: start at `/contacts?search=zed&page=2`, click `New contact`, save `Ada` / `Lovelace`; `getLocation().pathname` is `/contacts/{newId}`, the heading `Ada Lovelace` shows, the notice `Contact "Ada Lovelace" created.` is in the `Notifications` region; `goBack()` shows `/contacts?search=zed&page=2` (the create page was replaced).
    - `names a first-name-only contact by first name alone` → same name with `[AC-052]`: `Contact "Cher" created.`.
    - `shows no confirmation on the list before any create` → `shows no created notice before any create [AC-052]`: the region is empty on `/contacts`.
    - `stays on the create page and shows no confirmation while the POST is held` → same name with `[AC-052]`: pathname stays `/contacts/new` and the region is empty until release; then the notice shows on the detail page.
    - `shows the loading state, not a stale table, while the second GET is held, then the new row` → `fetches the list again after a create, showing loading rather than a stale table [AC-053]`: start at `/contacts` with `[Babbage]`; create `Ada Lovelace`; land on the detail page; click the `Contacts` nav link; while the second list GET is held, `Loading contacts…` shows inside `main` and no table; after release both rows show and exactly two list GETs are recorded.
    - `leaves no alert behind and shows the confirmation when the second attempt succeeds after a 500 [AC-044]`: expected `pathname` changes from `/contacts` to `/contacts/00000000-0000-7000-8000-00000000ffff`, and the test registers that contact's GET. Its alert, POST-count, and notice assertions are unchanged.
    - Tests that land on the detail page register `GET /api/contacts/{newId}` (to-dos come from the default handler).
  - **Likely source files:** `C/NewContactPage.tsx`
  - **Done when:** the ACs pass; spec 004 AC-047 (Cancel → `/contacts`) tests still pass. The suite, lint, typecheck, and build are green.

- [x] T-08: Contact's to-dos: request, items, count, due dates — done 2026-12-07: features/todos (todoText, useTodos, ContactTodosSection, TodoItem); one GET page=1 pageSize=100; TZ guards (forks pool asserted); owner-approved exact-path filter in the T-05 AC-002 test; review APPROVE, nits 1–2 applied (nit 3 encoding test deferred)
  - **ACs:** AC-012, AC-013, AC-014, AC-019
  - **Depends on:** T-04
  - **Tests (test-writer):**
    - `T/todoText.test.ts` (new): `todoCountText(3, 3)` → `3 to-dos`, `(1, 1)` → `1 to-do`, `(0, 0)` → `0 to-dos`, `(100, 150)` → `Showing 100 of 150 to-dos.`; `dueText('2026-03-01')` → `Due 2026-03-01`, `dueText(null)` → `null` [AC-013, AC-014].
    - `T/ContactTodosSection.test.tsx` (new):
      - After the contact loads, a level-2 heading `To-dos` shows and exactly one `GET /api/contacts/{id}/todos` is sent with `page=1`, `pageSize=100`, and no `status` param [AC-012].
      - Three to-dos returned in a deliberately non-alphabetical order are shown as three `listitem`s in that order, each with a `checkbox` named by its title; the done one is checked, the open ones aren't; `Due 2026-03-01` shows for the one with a due date, and no `Due` text for the one with `dueDate: null` [AC-013].
      - `3 to-dos` for three items; `1 to-do` for one; `Showing 2 of 150 to-dos.` when two items come back with `totalCount: 150` [AC-014].
      - `it.each(['Pacific/Pago_Pago', 'Pacific/Kiritimati'])`: with `process.env.TZ` set (restored with `onTestFinished`), `dueDate` `'2026-03-01'` shows `Due 2026-03-01` and `'2026-12-31'` shows `Due 2026-12-31` [AC-019] (regression guard; may pass at RED once AC-013 passes in the same cycle, report it as a guard).
  - **Likely source files:** `T/useTodos.ts` (`todoKeys`, `useContactTodos`), `T/ContactTodosSection.tsx` (+ `.module.css`), `T/TodoItem.tsx`, `T/todoText.ts`, `C/ContactDetailPage.tsx`
  - **Done when:** the ACs pass; the due date string is never passed to `Date`; the checkbox has no `onChange` yet (`readOnly`), and done items have the done style. The suite, lint, typecheck, and build are green.

- [x] T-09: Contact's to-dos: loading, empty, error with Try again, contact gone — done 2026-12-07: to-dos loading/error (isError)/empty/items order, page rule 1 incl. to-dos 404; 8 tests; review APPROVE, should-fix 1 applied (Try-again-after-failed-refetch test, mutants verified killed); should-fix 2 (focus/reconnect refetch after a 404 re-shows the deleted contact) logged by the owner for a fix task before FINAL
  - **ACs:** AC-015, AC-016, AC-017, AC-018
  - **Depends on:** T-08, T-05
  - **Tests (test-writer):** `T/ContactTodosSection.test.tsx` (extended):
    - While the to-dos GET is held: `Loading to-dos…` is a `status` inside `main`, and the contact heading and details still show [AC-015].
    - An empty page shows `No to-dos for this contact yet.`, with no `list` named `To-dos` and no count text [AC-016].
    - A 500 problem, and separately a network error, show an `alert` `Couldn't load to-dos.` with `Try again`, while the contact heading still shows; `Try again` sends a second to-dos GET, shows the loading status while it's held, and then the items [AC-017].
    - A 404 problem for the to-dos shows the `Contact not found` heading and `Go to contacts` link, with no contact heading, no `To-dos` heading, no `Edit` link, and no `alert` [AC-018].
  - **Likely source files:** `T/ContactTodosSection.tsx`, `C/ContactDetailPage.tsx`
  - **Done when:** the ACs pass and the section follows the plan's rendering order. The suite, lint, typecheck, and build are green.

- [x] T-10: Add a to-do: form, client rules, accessible errors, focus — done 2026-12-07: todoFormRules (arithmetic date check, badInput), AddTodoForm (noValidate, accessible errors, focus), INVALID_DATE; 37 tests; review APPROVE, should-fixes applied (route id as contactId, 6 more invalid-date rows); owner chose form above the list (plan amended)
  - **ACs:** AC-020, AC-021, AC-022, AC-023, AC-030 (client-side errors)
  - **Depends on:** T-09
  - **Tests (test-writer):**
    - `T/todoFormRules.test.ts` (new):
      - Title blank and whitespace-only → `Required.`; 200 characters, and 200 with surrounding spaces → valid; 201 after trimming → `Must be 200 characters or fewer.` [AC-021, AC-022].
      - `isValidDateOnly`: valid `2026-03-01`, `2024-02-29`, `2000-02-29`, `0001-01-01`, `9999-12-31`; invalid `2026-02-29`, `1900-02-29`, `2026-13-01`, `2026-00-10`, `2026-04-31`, `0000-01-01`, `2026-3-1`, `20260301`, `2026/03/01`, `2026-03-01T00:00`, ` 2026-03-01x`, `abcd-ef-gh` [AC-023].
      - `validateTodoForm`: blank due date with `badInput: false` → no error; blank due date with `badInput: true` (an incomplete browser entry) → `Must be a valid date in YYYY-MM-DD format.`; `2026-02-30` → the same message; both fields invalid → both errors [AC-023].
    - `T/ContactTodosSection.add.test.tsx` (new):
      - The `Add a to-do` form shows a textbox `Title` (`toBeRequired()` via `aria-required`, no `required` or `maxlength` attribute), a field labelled `Due date` with `type="date"`, and an `Add to-do` button, in each to-dos state: held (loading), 500 (failed), empty, and with items [AC-020].
      - Submitting with Title empty, and with only spaces, shows `Required.` as Title's accessible description with `aria-invalid="true"`, and no `POST /api/todos` is recorded [AC-021, AC-030].
      - Pasting 201 characters shows `Must be 200 characters or fewer.` with no POST [AC-022].
      - After a submit blocked by a Title error, focus is on Title (jsdom can't produce a client-side Due date error, so focus on Due date is tested with a server error in T-12) [AC-030].
      - After a failed submit, typing a character into Title removes its error and `aria-invalid` without another submit; before any submit, nothing shows while typing [AC-030].
  - **Likely source files:** `T/todoFormRules.ts`, `lib/validationMessages.ts` (`INVALID_DATE`), `T/AddTodoForm.tsx` (+ `.module.css`), `T/ContactTodosSection.tsx`
  - **Done when:** the ACs pass; the form has `noValidate` and reads `validity.badInput` from the Due date input at submit; `onSubmit` doesn't POST yet. The suite, lint, typecheck, and build are green.

- [x] T-11: Add a to-do: send, adding state, success — done 2026-12-07: useCreateTodo (no retry, reload not awaited), toCreateTodoRequest, todoAddedNotice, lib/useNoticeHere; 10 tests incl. form-before-list guard and uppercase-GUID route; review APPROVE, should-fix applied (held-reload test, reload not awaited) + nits (imports, defensive-guard comment, ContactDetails formatting)
  - **ACs:** AC-024, AC-025, AC-026
  - **Depends on:** T-10
  - **Tests (test-writer):**
    - `T/todoFormRules.test.ts` (extended): `toCreateTodoRequest({ title: '  Call back ', dueDate: '2026-03-01' }, id)` → `{ title: 'Call back', notes: null, dueDate: '2026-03-01', contactId: id }`; blank due date → `dueDate: null` [AC-024].
    - `T/ContactTodosSection.add.test.tsx` (extended):
      - Title `  Call back  ` and Due date `2026-03-01` (typed into the date input): exactly one `POST /api/todos` with body `{ title: 'Call back', notes: null, dueDate: '2026-03-01', contactId: <this id> }` [AC-024].
      - Title only: one POST with `dueDate: null` [AC-024].
      - While the POST is held: the button is `Adding…` and disabled; a second click and an Enter in Title record no second POST [AC-025].
      - On 201: Title and Due date are empty, no error text, focus is on Title, `To-do "Call back" added.` is in the `Notifications` region (the title as returned by the API, so the 201 handler returns a different-case title to prove it), and a second to-dos GET is sent and the new item appears in the list [AC-026].
  - **Likely source files:** `T/useTodos.ts` (`useCreateTodo`), `T/AddTodoForm.tsx`, `T/todoFormRules.ts`, `T/todoText.ts` (`todoAddedNotice`), `lib/useNoticeHere.ts`
  - **Done when:** the ACs pass. The suite, lint, typecheck, and build are green.

- [x] T-12: Add a to-do: server errors, contact gone, unexpected failure, resubmitting — done 2026-12-08: todoFormErrors (fields, form, contactGone, generic), AddTodoForm server errors via ErrorAlert, re-check after any failure; 21 tests; review APPROVE after 1 fix cycle (no re-check after server failure; 2 guard tests added). Note: the first re-review run deleted src/ by accident; restored from git, local dev DB lost
  - **ACs:** AC-027, AC-028, AC-029, AC-031, AC-030 (server-side errors)
  - **Depends on:** T-11
  - **Tests (test-writer):**
    - `T/todoFormErrors.test.ts` (new): `title`/`dueDate` keys → fields (two messages joined with a space); `notes` and an unknown key → `form` verbatim; a `contactId` key → `contactGone: true` and its message nowhere; `unexpected` `ApiError` and a plain `Error` → `{ fields: {}, form: ["The to-do couldn't be added. Try again."] }` [AC-027, AC-028, AC-029].
    - `T/ContactTodosSection.add.test.tsx` (extended):
      - A 400 `{ title: ['Must be 200 characters or fewer.'], dueDate: ['Must be a valid date in YYYY-MM-DD format.'] }` for client-valid input shows each message verbatim under its field with `aria-invalid`, keeps both values, and focus goes to Title; a 400 `{ notes: ['Something odd.'] }` shows an `alert` containing `Something odd.` [AC-027, AC-030].
      - A 400 `{ contactId: ['Must refer to an existing contact.'] }` shows an `alert` with `This contact no longer exists.` and a `Go to contacts` link to `/contacts`; `Must refer to an existing contact.` appears nowhere [AC-028].
      - A 500 problem, a network error, and a 400 without `errors` each show an `alert` `The to-do couldn't be added. Try again.`, keep the values, and re-enable `Add to-do` [AC-029].
      - After a 400 on `title`, editing Title removes that error without a submit [AC-030].
      - A 400 on `dueDate` only moves focus to Due date, which has `aria-invalid="true"` and the message as its accessible description [AC-030].
      - First attempt 400 on `title`; second attempt held: no Title error and no alert while pending; answered with a 400 on `dueDate`, only the Due date error shows [AC-031].
      - First attempt 500; second attempt succeeds: no alert remains and the notice shows [AC-031].
  - **Likely source files:** `T/todoFormErrors.ts`, `T/AddTodoForm.tsx`
  - **Done when:** the ACs pass; alerts use `ErrorAlert`. The suite, lint, typecheck, and build are green.

- [x] T-13: Complete and reopen a to-do — done 2026-12-08: useSetTodoDone per item (setQueryData from the 200, in-flight refetch restarted), checkbox disabled while pending, focus returns to it only if focus fell to the page; 9 tests; review APPROVE, should-fixes applied (stale-refetch race, uppercase-GUID guard) + owner decisions (focus return, only when lost; 404 focus to the alert in T-14); orchestrator mutation check: all 3 mutants killed
  - **ACs:** AC-032, AC-033, AC-034
  - **Depends on:** T-08
  - **Tests (test-writer):** `T/ContactTodosSection.toggle.test.tsx` (new):
    - Ticking open `Call back` sends exactly one `POST /api/todos/{id}/complete`; when it answers 200 with `isDone: true`, the checkbox is checked [AC-032].
    - Unticking done `Send invoice` sends exactly one `POST /api/todos/{id}/reopen`; on 200 with `isDone: false`, it is unchecked [AC-033].
    - While the complete request for `Call back` is held: its checkbox is disabled and still unchecked; `Send invoice`'s checkbox is enabled; after release it is checked and enabled [AC-034].
    - No to-dos GET beyond the first is sent after a 200 (the item is updated from the response) [AC-032].
  - **Likely source files:** `T/useTodos.ts` (`useSetTodoDone`), `T/TodoItem.tsx`, `T/ContactTodosSection.tsx`
  - **Done when:** the ACs pass; each item owns its mutation; no optimistic update. The suite, lint, typecheck, and build are green.

- [x] T-14: Complete and reopen: to-do gone, unexpected failure — done 2026-12-08: section-level alert (404 no-longer-exists + refetch, unexpected try-again), cleared when any toggle starts, 404 alert focused only if focus fell to the page; ErrorAlert optional tabIndex/ref; 9 tests; review APPROVE after 1 fix cycle (alert not cleared on start); nit deferred to FINAL: drop the clear-on-success, which can hide another item’s failure
  - **ACs:** AC-035, AC-036
  - **Depends on:** T-13, T-05
  - **Tests (test-writer):** `T/ContactTodosSection.toggle.test.tsx` (extended):
    - Complete answers 404: an `alert` `This to-do no longer exists.` shows, a second to-dos GET is sent, and (the second GET omitting it) `Call back` is no longer listed while the alert remains [AC-035].
    - The same for reopen [AC-035].
    - Complete answers 404 after the checkbox was ticked from the keyboard (focus it, press Space): once the alert `This to-do no longer exists.` shows, it has focus (`toHaveFocus()`), and it keeps focus after the second to-dos GET removes `Call back`. The alert isn't a Tab stop: it has `tabindex="-1"` [AC-035].
    - Complete answers 500, and separately a network error: an `alert` `Couldn't update "Call back". Try again.` shows; the checkbox is unchecked and enabled [AC-036].
    - After that failure, ticking it again with a 200 removes the alert and checks the box [AC-036].
  - **Likely source files:** `T/ContactTodosSection.tsx`, `T/TodoItem.tsx`, `T/useTodos.ts`, `components/ErrorAlert.tsx` (optional `tabIndex`/`ref`, plan amendment 2026-12-08)
  - **Done when:** the ACs pass; the alert is section-level and uses `ErrorAlert`. The suite, lint, typecheck, and build are green.

- [x] T-15: Contact form carry-overs on the create page: email input, Cancel disabled while saving — done 2026-12-08: Email type="email" (noValidate kept), Cancel aria-disabled + prevented while saving with a muted style; 4 tests; Q8: comment only, padded value still passes; review APPROVE, owner-approved fixes (renderCreatePage serves the created contact — removes MSW unhandled-request errors in 5 spec 004 tests since T-07; muted Cancel style); nit to FINAL: add email steps to NFR-008
  - **ACs:** AC-054 (create), AC-051 (create)
  - **Depends on:** T-05
  - **Tests (test-writer):**
    - `C/NewContactPage.validation.test.tsx` (extended):
      - Email has `type="email"` and is found as `getByRole('textbox', { name: 'Email' })` [AC-054].
      - With `ada@` in Email, submitting shows the app's `Must be a valid email address.` (the form has `novalidate`, so nothing blocks submit) and no POST [AC-054] (guard for the message; the `type` assertion fails at RED).
    - `C/NewContactPage.test.tsx` (extended):
      - While the POST is held, `Cancel` has `aria-disabled="true"` (or is `disabled`); clicking it leaves `getLocation().pathname` at `/contacts/new`. After the POST is released and fails with a 500, `Cancel` is enabled again and leads to `/contacts` [AC-051].
    - **Q8 check (plan item 6):** in `sends one POST with the trimmed values of all six fields [AC-038]`, add a comment that jsdom sanitizes `type="email"` values, so Email trimming is proven by `toCreateContactRequest` `trims every field [AC-038]` (unit). If the padded `' ada@example.com '` makes that page test fail, change only that value to `'ada@example.com'`. Report which case applied.
  - **Likely source files:** `C/ContactForm.tsx`
  - **Done when:** the ACs pass; all spec 004 create-form tests are green. The suite, lint, typecheck, and build are green.

- [x] T-16: Edit page: route, prefilled form, load states, client rules, Cancel — done 2026-12-08: /contacts/:id/edit route, EditContactPage (data first, form never unmounts once loaded), ContactForm initialValues read once, toContactFormValues, shared ContactLoadState used by the detail page too; 19 tests; review APPROVE after 1 fix cycle (failed background refetch replaced the form and lost typed values)
  - **ACs:** AC-037, AC-038, AC-039, AC-049, AC-050, AC-054 (edit); AC-004 (edit route row)
  - **Depends on:** T-05, T-15
  - **Tests (test-writer):**
    - `C/contactFormRules.test.ts` (extended): `toContactFormValues` maps every `null` to `''` and keeps strings unchanged [AC-037].
    - `C/EditContactPage.test.tsx` (new):
      - Clicking `Edit` on the detail page, and separately opening `/contacts/{id}/edit` directly, shows the heading `Edit contact`, the six fields prefilled (a `null` field empty), First name `toBeRequired()`, a `Save` button and a `Cancel` link [AC-037].
      - Email on the edit page has `type="email"` and role `textbox` [AC-054].
      - While the GET is held: `Loading contact…` inside `main` and no form; a 404 (and `/contacts/not-a-guid/edit`) shows `Contact not found` and no form; a 500 shows `Couldn't load this contact.` with `Try again`, no form, and `Try again` then shows the form [AC-038].
      - Clearing First name and submitting shows `Required.` with focus on First name; pasting 101 characters into Last name shows the 100 message; `ada@` in Email shows the email message; no `PUT` is recorded in any case [AC-039].
      - After typing `Augusta` into First name, `queryClient.invalidateQueries({ queryKey: ['contacts'] })` with the GET now returning `firstName: 'Grace'`: after the refetch completes (count GETs), First name still shows `Augusta` and the other fields keep their values [AC-049].
      - `Cancel` (with an unchanged form, and separately after editing fields) navigates to `/contacts/{id}` and records no `PUT` [AC-050].
    - `App.test.tsx` (extended): the region is present at first render on `/contacts/{id}/edit` [AC-004].
  - **Likely source files:** `App.tsx`, `C/EditContactPage.tsx`, `C/ContactForm.tsx` (`initialValues`), `C/contactFormRules.ts` (`toContactFormValues`), `C/ContactDetailPage.tsx` (share the load-state pieces with the edit page in the refactor step)
  - **Done when:** the ACs pass; `onSubmit` doesn't PUT yet; the form reads `initialValues` once. The suite, lint, typecheck, and build are green.

- [x] T-17: Edit page: save, saving state, success, fresh data — done 2026-12-08: useUpdateContact (set detail, remove lists; not retried), toUpdateContactRequest via shared toContactRequest (Nit 28 rows for both), updatedNotice, save navigates replace to the detail page; 10 tests; review APPROVE, nit 3 applied (held follow-up GET returns the saved contact); nits deferred to FINAL: plan wording on hook-level onSuccess, uppercase-GUID save test
  - **ACs:** AC-040, AC-041, AC-047, AC-048, AC-051 (edit)
  - **Depends on:** T-16, T-01, T-06
  - **Tests (test-writer):**
    - `C/contactFormRules.test.ts` (extended): `toUpdateContactRequest` trims every field (padded Email included) and maps blank optional fields to `null` [AC-040]. **Nit 28 rows** (plan item 7): `toCreateContactRequest` and `toUpdateContactRequest` each map a blank first name and a whitespace-only first name to `firstName: ''`, never `null`.
    - `C/EditContactPage.save.test.tsx` (new):
      - Editing Last name to `  Byron ` and clearing Company: exactly one `PUT /api/contacts/{id}` with all six fields trimmed, `company: null` [AC-040].
      - Saving with no change still sends one PUT with the loaded values [AC-040].
      - While the PUT is held: `Saving…`, disabled; a second click and Enter record no second PUT [AC-041]; `Cancel` has `aria-disabled="true"` and clicking it leaves the address at `/contacts/{id}/edit` [AC-051].
      - On 200 (response `firstName: 'Augusta'`): `getLocation().pathname` is `/contacts/{id}`; `Contact "Augusta Lovelace" updated.` is in the `Notifications` region; the heading `Augusta Lovelace` shows while the detail page's follow-up GET is held (so it comes from the saved response, not the pre-update cache); `goBack()` does not show `Edit contact` [AC-047].
      - Start at `/contacts` (list with `Ada Lovelace`), open the contact, Edit, save; click the `Contacts` nav link; while the second list GET is held `Loading contacts…` shows and no table; exactly two list GETs [AC-048].
  - **Likely source files:** `C/useContacts.ts` (`useUpdateContact`), `C/contactFormRules.ts` (`toUpdateContactRequest`), `C/EditContactPage.tsx`, `C/contactNotices.ts` (`updatedNotice`), `api/types.ts`
  - **Done when:** the ACs pass; cache actions follow the plan table (set detail, remove lists, then navigate with replace). The suite, lint, typecheck, and build are green.

- [x] T-18: Edit page: server validation, duplicate email, contact gone, unexpected failure, resubmitting — done 2026-12-08: toContactFormErrors update mode (404 → contactGone), contact-gone alert with Go to contacts, edit-page server errors from the mutation; 16 tests; review APPROVE, should-fix + nit applied (blocked-resubmit test over 500 and 404; typed values kept after failures)
  - **ACs:** AC-042, AC-043, AC-044, AC-045, AC-046
  - **Depends on:** T-17
  - **Tests (test-writer):**
    - `C/contactFormErrors.test.ts` (extended): in `'update'` mode a 404 `ApiError` → `{ fields: {}, form: [], contactGone: true }`; in default (`'create'`) mode a 404 still → the save-failed message; `validation` and `conflict` map the same in both modes [AC-042, AC-043, AC-044, AC-045].
    - `C/EditContactPage.save.test.tsx` (extended):
      - A 400 `{ lastName: [...], email: [...] }` shows each message verbatim under its field with `aria-invalid`; a 400 `{ nickname: ['Something odd.'] }` shows an `alert` with it; values kept; still on `/contacts/{id}/edit` with heading `Edit contact` [AC-042].
      - A 409 shows `A contact with this email already exists.` under Email, `aria-invalid="true"`, focus on Email, values kept, page unchanged [AC-043].
      - A 404 shows an `alert` `This contact no longer exists, so your changes can't be saved.` with a `Go to contacts` link to `/contacts`; values kept; page unchanged [AC-044].
      - A 500, a network error, and a 400 without `errors` show `The contact couldn't be saved. Try again.`; values kept; `Save` enabled; page unchanged [AC-045].
      - First attempt 409; second attempt held: no duplicate message and no alert while pending; answered 400 on `phone`: only the Phone error. First attempt 404; second succeeds: no alert remains and the detail page shows the updated notice [AC-046].
  - **Likely source files:** `C/contactFormErrors.ts`, `C/ContactForm.tsx` (`contactGone` alert), `C/EditContactPage.tsx`
  - **Done when:** the ACs pass; existing `contactFormErrors.test.ts` and create-page tests are green unchanged. The suite, lint, typecheck, and build are green.

- [x] T-19: Delete dialog: open, focus, modality, cancel, Escape — done 2026-12-08: ModalDialog (portal, aria-modal, inert siblings restored exactly, document key listener, focus to Cancel and back), DeleteContactDialog, Delete contact opens it; 8 tests; review APPROVE, should-fix applied (dialog closed when the page leaves the loaded state) + inert-restore guard
  - **ACs:** AC-055, AC-056; NFR-007 (component part)
  - **Depends on:** T-05
  - **Tests (test-writer):** `C/ContactDetailPage.delete.test.tsx` (new):
    - Clicking `Delete contact` shows a `dialog` named `Delete "Ada Lovelace"?` with description `Their to-dos will be kept but will no longer be linked to a contact.`, buttons `Cancel` and `Delete`; focus is on `Cancel`; no `DELETE` is recorded [AC-055].
    - `Cancel` closes the dialog, records no `DELETE`, and focus is on `Delete contact`; the same for Escape [AC-056].
    - While open, `user.tab()` from `Cancel` goes to `Delete`, then wraps to `Cancel`; `user.tab({ shift: true })` from `Cancel` goes to `Delete` [NFR-007].
    - While open, the `Delete contact` button, the `Edit` link, and the `Contacts` nav link each have an `[inert]` ancestor (`closest('[inert]')`); after closing, none do [NFR-007].
  - **Likely source files:** `components/ModalDialog.tsx` (+ `.module.css`), `C/DeleteContactDialog.tsx`, `C/ContactDetailPage.tsx`
  - **Done when:** the ACs pass; the dialog follows ADR-0011 (portal, `aria-modal`, `inert` siblings restored, `document` key listener). The `Delete` button sends nothing yet. The suite, lint, typecheck, and build are green.

- [x] T-20: Delete: send, in progress, success, already deleted, failure — done 2026-12-08: useDeleteContact (404 = deleted; navigate first, then remove contactKeys.all and todoKeys.all), deletedNotice, Deleting… with both buttons disabled and Escape ignored, in-dialog failure alert, ModalDialog container focus when busy and layout-effect inert restore; 14 tests; review APPROVE, should-fixes applied (all caches cleared incl. uppercase routes, notice no longer lands while #root is inert, focus pull-in guard); nit to FINAL: plan.md:403 overstates what the one-GET test proves
  - **ACs:** AC-057, AC-058, AC-059, AC-060
  - **Depends on:** T-19, T-01, T-03
  - **Tests (test-writer):** `C/ContactDetailPage.delete.test.tsx` (extended):
    - `Delete` sends exactly one `DELETE /api/contacts/{id}`; while it's held, both buttons are disabled, the button reads `Deleting…`, and pressing Escape leaves the dialog open [AC-057].
    - On 204: `getLocation()` is `/contacts` with empty `search`; `Contact "Ada Lovelace" deleted.` is in the `Notifications` region; `goBack()` doesn't show the deleted contact's page. Starting from `/contacts` (list cached with `Ada Lovelace`) then opening the contact and deleting: while the next list GET is held `Loading contacts…` shows and no table, then the list without her; exactly two list GETs and exactly one `GET /api/contacts/{id}` are recorded [AC-058].
    - On a 404 problem: the same outcome as 204 (address, notice, refetched list) [AC-059].
    - On a 500 problem and a network error: the dialog stays open with an `alert` `The contact couldn't be deleted. Try again.` inside it; both buttons are enabled again; the address is still `/contacts/{id}` [AC-060].
  - **Likely source files:** `C/useContacts.ts` (`useDeleteContact`), `C/DeleteContactDialog.tsx`, `C/contactNotices.ts` (`deletedNotice`), `C/ContactDetailPage.tsx`
  - **Done when:** the ACs pass; navigation happens before the cache removals in one synchronous callback (plan table). The suite, lint, typecheck, and build are green.

- [x] T-21: Contact not found stays through focus and reconnect refetches (T-09 review, Should-fix 2; plan amendment 2026-12-07) — done 2026-12-08: refetchUnlessNotFound in lib/queryClient, used by useContact and useContactTodos for focus and reconnect; 15 tests; review APPROVE (all listed mutants killed; suite green in shuffled order), should-fix applied (a 500 still refetches on focus/reconnect)
  - **ACs:** AC-008, AC-018
  - **Depends on:** T-09 (T-05 for the contact-404 state). Doesn't touch T-20's delete cache rules (see the plan amendment).
  - **Tests (test-writer):** trigger focus with `focusManager.setFocused(true)` and reconnect with `onlineManager.setOnline(false)` then `setOnline(true)`, both from `@tanstack/react-query` inside `act`. Restore both with `onTestFinished` (`focusManager.setFocused(undefined)`, `onlineManager.setOnline(true)`). Run each page test as an `it.each` over `focus` and `reconnect`.
    - `lib/queryClient.test.tsx` (extended): `refetchUnlessNotFound` unit table. `false` for a 404 `ApiError`. `true` for `error: null`, a 400, 409 and 500 `ApiError`, a network-failure `ApiError` (status `null`), and a plain `Error` [AC-008, AC-018].
    - `C/ContactDetailPage.test.tsx` (extended): the contact GET answers a 404 problem first and holds every later request (`deferred()`). After `Contact not found` shows, trigger the event, then let pending timers and promises flush (for example `await act(() => new Promise((r) => setTimeout(r, 0)))`) so a refetch, if one were sent, would have rendered. Then assert all of the following: the `Contact not found` heading and `Go to contacts` link still show; there's no `Loading contact…` status in `main`; there's no `Edit` link, no `Delete contact` button and no `alert`; exactly one `GET /api/contacts/{id}` is recorded [AC-008].
    - `T/ContactTodosSection.test.tsx` (extended): the contact GET answers `Ada Lovelace` first and holds the next request. The to-dos GET answers a 404 problem first and holds any later request. After `Contact not found` shows, trigger the event and wait until a second `GET /api/contacts/{id}` is recorded, which proves the event reached the queries. Then assert: `Contact not found` and `Go to contacts` still show; there's no `Ada Lovelace` heading, no `Edit` link, no `Delete contact` button, no `To-dos` heading and no `Loading to-dos…`; exactly one to-dos GET is recorded. Release the held contact GET with `Ada Lovelace` and assert `Contact not found` still shows and no `Ada Lovelace` heading appears [AC-018].
    - Every test above is expected to fail at RED for the right reason: the unit test because `refetchUnlessNotFound` doesn't exist yet; the page tests because the refetch is sent and the contact or loading state replaces Contact not found while it's held. No guards are expected; report any test that passes at RED.
  - **Likely source files:** `lib/queryClient.ts` (`refetchUnlessNotFound`), `C/useContacts.ts` (`useContact`), `T/useTodos.ts` (`useContactTodos`)
  - **Done when:** the ACs pass; both hooks set `refetchOnWindowFocus` and `refetchOnReconnect` to `refetchUnlessNotFound`; `shouldRetryQuery`, `createQueryClient()` and the page rendering rules are unchanged; no new dependency. Each of these mutants fails at least one test: applying the predicate to only one hook, to only one of the two options, or a predicate that returns `false` for any error. The suite, lint, typecheck, and build are green.

- [x] T-22: Due date message names no format (owner finding, NFR-008 step 2; spec amended 2026-12-09) — done 2026-12-09: INVALID_DATE is `Must be a valid date.`; 1 new page test (badInput stub) + 3 rule tests updated; server 400 fixtures keep the API text (shown verbatim); review APPROVE
  - **ACs:** AC-023
  - **Depends on:** T-10 (add form), T-21
  - **Tests (test-writer):** change only the expected client-side Due date message from `Must be a valid date in YYYY-MM-DD format.` to `Must be a valid date.`:
    - `T/todoFormRules.test.ts` (`INVALID_DATE` constant) [AC-023]. (As built: the four `dueMessage` constants in `T/ContactTodosSection.add.test.tsx` are server 400 fixtures and keep the API text.)
    - Leave `T/todoFormErrors.test.ts` unchanged: it proves a server 400 `dueDate` message is shown verbatim, and the API message stays `Must be a valid date in YYYY-MM-DD format.` (ADR-0006, ADR-0007).
    - Add one test in `T/ContactTodosSection.add.test.tsx` (or extend an existing AC-023 test) asserting the old `YYYY-MM-DD` wording is not shown for a client-side rejection [AC-023].
    - Expected RED: the changed assertions fail because the app still shows the old text.
  - **Likely source files:** `lib/validationMessages.ts` (`INVALID_DATE`)
  - **Done when:** AC-023 passes with the new message; server messages still shown verbatim; the suite, lint, typecheck, and build are green.

## FINAL (reviewer)
FINAL review: APPROVE (2026-12-08; 571 web tests, 649 backend tests, lint, typecheck, build green). Owner's NFR-008 manual check: PASS on 2026-12-09, all 10 steps (after T-22; recorded in review.md).
- Full `TEST_CMD`, `LINT_CMD`, `TYPECHECK_CMD`, and `BUILD_CMD` pass.
- Inspection (NFR-001, NFR-002, NFR-003, NFR-005, NFR-006):
  - no `fetch(` outside `api/client.ts`; no `console.` in `web/src` outside tests;
  - no test-id or class queries; no `vi.mock` of modules or hooks;
  - every `role="alert"` outside tests is rendered by `components/ErrorAlert.tsx` (one shared style);
  - spec 004 test edits are exactly the plan's items 1 to 7 (diff `web/src/features/contacts/*.test.tsx` against `main`). (as built: items 1 to 7 plus three owner-approved extras, listed in `specs/004-web-contacts-list-create/spec.md`, Implementation notes)
- **NFR-008 manual check** against the real API (`DEV_API_CMD` + `DEV_WEB_CMD`), recorded in `review.md` (the owner runs it; not a CI gate). Merged on 2026-12-08 with the steps the task reviews added (T-10, T-14, T-15, T-19, T-20); identical to the FINAL review's checklist:
  - [x] 1. **Create:** create a contact. You land on its page, and `Contact "…" created.` shows above the page content.
  - [x] 2. **Add to-dos:** add one to-do with a due date and one without. Type a partial due date (only the month, for example) and submit: `Must be a valid date.` shows under Due date (amended 2026-12-09, T-22), no browser bubble appears, and nothing is sent (Network tab). After a successful add, Title is empty and focused.
  - [x] 3. **Complete and reopen:** complete and reopen a to-do. Done to-dos look different (struck through or muted). **Keyboard:** Tab to a checkbox and press Space; after the response, focus is back on that checkbox and the next Space toggles it again. **Gone:** delete a to-do through the API (`DELETE /api/todos/{id}`), then press Space on it: `This to-do no longer exists.` is announced and takes focus, Tab doesn't stop on the alert, and the item disappears.
  - [x] 4. **Edit:** clear a field and save; it shows `Not set`. Save another contact's email; `A contact with this email already exists.` shows under Email. **Email (T-15):** type `  ada@example.com  ` with spaces around it, save, and confirm the stored email has no spaces (detail page and `GET /api/contacts/{id}`). Type `ada@` and save: the app's `Must be a valid email address.` shows under Email, no browser validation bubble appears, and nothing is sent. Repeat both on the create page.
  - [x] 5. **Cancel while saving (AC-051):** throttle the network (DevTools, Slow 3G) and save. Cancel looks muted (grey, no underline, not-allowed cursor), and clicking it or pressing Enter on it doesn't leave the page.
  - [x] 6. **Delete:** delete a contact that has to-dos. Then `GET /api/todos` (or each to-do by id) shows those to-dos with `contactId: null`.
  - [x] 7. **Dialog in a real browser (NFR-007):** the screen reader announces the dialog's name and description, and focus starts on Cancel. Tab and Shift+Tab wrap inside the dialog. Mouse clicks on the page behind it do nothing. Escape closes it, and focus returns to `Delete contact`. With throttling, while `Deleting…` shows, Escape does nothing and Tab stays in the dialog. With the API stopped, Delete shows `The contact couldn't be deleted. Try again.` inside the dialog, the alert is announced, the buttons re-enable, and Tab moves within the dialog. Also note whether the overlay covers everything and whether the background scrolls (not required).
  - [x] 8. **Screen reader announcements:** the created, updated, **deleted** (confirm it is announced, not only shown) and to-do-added notices are announced. Add two to-dos with the same title one after the other: the second notice is announced again. Error alerts are announced when they appear (an add failure, a toggle failure, a save failure).
  - [x] 9. **Alerts look alike (NFR-006):** stop the API and load the list, a contact, and a contact's to-dos, then try a save, an add, a toggle and a delete. Every error alert has the same colour and spacing.
  - [x] 10. *(Optional)* With the API stopped, a failed contact load shows its error after about 1 s (one retry). An unknown id shows `Contact not found` at once (no retry).

## Traceability
| AC / NFR | Task(s) | Test file(s) (find tests by their `[AC-nnn]` title tag) |
|---|---|---|
| AC-001 | T-06 | `C/ContactsPage.test.tsx` |
| AC-002 | T-04 | `C/ContactDetailPage.test.tsx` |
| AC-003 | T-06 | `C/ContactDetailPage.test.tsx` |
| AC-004 | T-03 (+ route rows in T-04, T-16) | `lib/notice.test.ts`, `components/AppLayout.test.tsx`, `App.test.tsx` |
| AC-005 | T-03 | `components/AppLayout.test.tsx` |
| AC-006 | T-04 | `C/ContactDetailPage.test.tsx` |
| AC-007 | T-04 | `C/ContactDetailPage.test.tsx` |
| AC-008 | T-05 (client basis T-01), T-21 (focus/reconnect) | `C/ContactDetailPage.test.tsx`, `api/client.test.ts`, `lib/queryClient.test.tsx` |
| AC-009 | T-05 | `C/ContactDetailPage.test.tsx` |
| AC-010 | T-05 | `C/ContactDetailPage.test.tsx` |
| AC-011 | T-04 | `C/ContactDetailPage.test.tsx` |
| AC-012 | T-08 | `T/ContactTodosSection.test.tsx` |
| AC-013 | T-08 | `T/ContactTodosSection.test.tsx`, `T/todoText.test.ts` |
| AC-014 | T-08 | `T/ContactTodosSection.test.tsx`, `T/todoText.test.ts` |
| AC-015 | T-09 | `T/ContactTodosSection.test.tsx` |
| AC-016 | T-09 | `T/ContactTodosSection.test.tsx` |
| AC-017 | T-09 | `T/ContactTodosSection.test.tsx` |
| AC-018 | T-09, T-21 (focus/reconnect) | `T/ContactTodosSection.test.tsx`, `lib/queryClient.test.tsx` |
| AC-019 | T-08 | `T/ContactTodosSection.test.tsx` (TZ `it.each`) |
| AC-020 | T-10 | `T/ContactTodosSection.add.test.tsx` |
| AC-021 | T-10 | `T/ContactTodosSection.add.test.tsx`, `T/todoFormRules.test.ts` |
| AC-022 | T-10 | `T/ContactTodosSection.add.test.tsx`, `T/todoFormRules.test.ts` |
| AC-023 | T-10, T-22 (message wording) (+ NFR-008 manual for a partial entry, Q5) | `T/todoFormRules.test.ts`, `T/ContactTodosSection.add.test.tsx` |
| AC-024 | T-11 | `T/ContactTodosSection.add.test.tsx`, `T/todoFormRules.test.ts` |
| AC-025 | T-11 | `T/ContactTodosSection.add.test.tsx` |
| AC-026 | T-11 | `T/ContactTodosSection.add.test.tsx` |
| AC-027 | T-12 | `T/ContactTodosSection.add.test.tsx`, `T/todoFormErrors.test.ts` |
| AC-028 | T-12 | `T/ContactTodosSection.add.test.tsx`, `T/todoFormErrors.test.ts` |
| AC-029 | T-12 | `T/ContactTodosSection.add.test.tsx`, `T/todoFormErrors.test.ts` |
| AC-030 | T-10 (client), T-12 (server) | `T/ContactTodosSection.add.test.tsx` |
| AC-031 | T-12 | `T/ContactTodosSection.add.test.tsx` |
| AC-032 | T-13 | `T/ContactTodosSection.toggle.test.tsx` |
| AC-033 | T-13 | `T/ContactTodosSection.toggle.test.tsx` |
| AC-034 | T-13 | `T/ContactTodosSection.toggle.test.tsx` |
| AC-035 | T-14 | `T/ContactTodosSection.toggle.test.tsx` |
| AC-036 | T-14 | `T/ContactTodosSection.toggle.test.tsx` |
| AC-037 | T-16 | `C/EditContactPage.test.tsx`, `C/contactFormRules.test.ts` |
| AC-038 | T-16 | `C/EditContactPage.test.tsx` |
| AC-039 | T-16 | `C/EditContactPage.test.tsx` |
| AC-040 | T-17 (client basis T-01) | `C/EditContactPage.save.test.tsx`, `C/contactFormRules.test.ts`, `api/client.test.ts` |
| AC-041 | T-17 | `C/EditContactPage.save.test.tsx` |
| AC-042 | T-18 | `C/EditContactPage.save.test.tsx`, `C/contactFormErrors.test.ts` |
| AC-043 | T-18 | `C/EditContactPage.save.test.tsx`, `C/contactFormErrors.test.ts` |
| AC-044 | T-18 | `C/EditContactPage.save.test.tsx`, `C/contactFormErrors.test.ts` |
| AC-045 | T-18 | `C/EditContactPage.save.test.tsx`, `C/contactFormErrors.test.ts` |
| AC-046 | T-18 | `C/EditContactPage.save.test.tsx` |
| AC-047 | T-17 | `C/EditContactPage.save.test.tsx` |
| AC-048 | T-17 | `C/EditContactPage.save.test.tsx` |
| AC-049 | T-16 | `C/EditContactPage.test.tsx` |
| AC-050 | T-16 | `C/EditContactPage.test.tsx` |
| AC-051 | T-15 (create), T-17 (edit) | `C/NewContactPage.test.tsx`, `C/EditContactPage.save.test.tsx` |
| AC-052 | T-07 | `C/NewContactPage.test.tsx` |
| AC-053 | T-07 | `C/NewContactPage.test.tsx` |
| AC-054 | T-15 (create), T-16 (edit) | `C/NewContactPage.validation.test.tsx`, `C/EditContactPage.test.tsx` |
| AC-055 | T-19 | `C/ContactDetailPage.delete.test.tsx` |
| AC-056 | T-19 | `C/ContactDetailPage.delete.test.tsx` |
| AC-057 | T-20 | `C/ContactDetailPage.delete.test.tsx` |
| AC-058 | T-20 | `C/ContactDetailPage.delete.test.tsx` |
| AC-059 | T-20 (client basis T-01) | `C/ContactDetailPage.delete.test.tsx`, `api/client.test.ts` |
| AC-060 | T-20 | `C/ContactDetailPage.delete.test.tsx` |
| AC-061 | T-02 | `lib/queryClient.test.tsx` |
| NFR-001 | all tasks; FINAL review | all test files (MSW + `renderWithProviders`; ProblemDetails from `test/msw/problems.ts`) |
| NFR-002 | all tasks; FINAL review | all component test files (role, label, and text queries only) |
| NFR-003 | T-01; FINAL review | `api/client.test.ts`; inspection |
| NFR-004 | every task's evidence; FINAL | command evidence (`LINT_CMD`, `TYPECHECK_CMD`, `FRONTEND_TEST_CMD`, `BUILD_CMD`); backend suite in FINAL `TEST_CMD` |
| NFR-005 | T-01; FINAL review | `api/client.test.ts`; inspection (no `console.`) |
| NFR-006 | T-05 (refactor); FINAL review + NFR-008 step 7 | inspection (`role="alert"` only in `ErrorAlert.tsx`) |
| NFR-007 | T-19; FINAL (NFR-008 step 6) | `C/ContactDetailPage.delete.test.tsx`; `review.md` manual record |
| NFR-008 | FINAL (manual) | `review.md` manual record |
