# MicroCRM Conventions

Read before writing or reviewing code. Changes to this file go through an ADR.

## REST API

| Aspect | Convention |
|---|---|
| Base path | `/api/{resource}` with plural nouns: `/api/contacts`, `/api/todos` |
| IDs | `Guid` (create with `Guid.CreateVersion7()`), route constraint `{id:guid}` |
| Create | `POST /api/contacts` → **201 Created** + `Location` header + resource body |
| Read | `GET /api/contacts/{id}` → **200**, or **404** if missing |
| List | `GET /api/contacts?page=1&pageSize=20&search=...` → **200** with `{ items, page, pageSize, totalCount }`; defaults page=1, pageSize=20, max pageSize=100 |
| Update | `PUT /api/contacts/{id}` (full replace) → **200** + updated resource; **404** if missing |
| Partial actions | Explicit sub-resources over PATCH, e.g. `POST /api/todos/{id}/complete` |
| Delete | `DELETE /api/contacts/{id}` → **204**; **404** if missing |
| Nested | `GET /api/contacts/{id}/todos` for a contact's to-dos |
| JSON | camelCase; enums as strings; instants (created, updated, completed) are ISO-8601 UTC `DateTimeOffset`; **calendar days** (a to-do's `dueDate`) are `DateOnly`, sent and returned as `YYYY-MM-DD` with no time or zone (ADR-0007; never pass it through `new Date(...)` in the web client); omit nothing, use `null` |
| Errors | RFC 9457 **ProblemDetails** (`application/problem+json`). 400 validation (with `errors` dictionary, field-validation errors only), 404 not found, 409 conflict. A 400 for an unreadable body (malformed JSON, empty body, wrong JSON type) is plain ProblemDetails without `errors`. Never leak exception details. **Message style** (ADR-0006): every message in `errors` is sentence case, starts with an uppercase letter, ends with a period, and doesn't name or quote the field or parameter (the `errors` key identifies it), e.g. `Required.`, `Must be 254 characters or fewer.`, `Must be a valid email address.`, `Must be an integer between 1 and 100.`, `Must be a valid date in YYYY-MM-DD format.`, `Must be a valid GUID.`, `Must refer to an existing contact.`, `Must be one of: open, done, overdue.`. A well-formed `contactId` that matches no contact is a 400 validation error on that field (ADR-0008), not 404 or 409. |
| Concurrency | Not in v1 unless a spec asks for it |
| Docs | OpenAPI served at `/openapi/v1.json` in Development |

## Backend (`src/MicroCrm.Api/`)

```
src/MicroCrm.Api/
  Program.cs                   composition root only: services, middleware, MapXxxEndpoints()
  Data/                        AppDbContext, entity configurations, Migrations/
  Features/
    Contacts/
      ContactsEndpoints.cs     static MapContactsEndpoints(this IEndpointRouteBuilder) using MapGroup("/api/contacts")
      ContactDtos.cs           request/response records (never expose EF entities)
      Contact.cs               entity + domain rules
    Todos/ ...
  Common/                      paging, ProblemDetails helpers, TimeProvider usage
```

- Minimal APIs with `MapGroup` per feature, `TypedResults` return types (`Results<Ok<T>, NotFound>`), `.WithName()` + `.WithSummary()` for OpenAPI.
- Validation: plain validation functions called from the handler (`ContactInput.Parse`, `ListQuery.Parse`) that trim first, then validate, and return all errors together; the handler returns `TypedResults.ValidationProblem(errors)`. Set `RouteHandlerOptions.ThrowOnBadRequest = false`. Conflicts use `TypedResults.Problem(statusCode: 409, ...)` so the content type is `application/problem+json`. See ADR-0004.
- `async` all the way; accept and pass `CancellationToken`.
- Inject `TimeProvider` for anything time-based (never `DateTime.UtcNow` directly) so tests can control time.
- Nullable reference types on; warnings are errors (see `Directory.Build.props`).
- EF Core: SQLite file DB in dev (`microcrm.db`, gitignored); one migration per spec task that changes the schema. Keep queries in handlers until duplication justifies extraction.
- SQLite `AlterColumn` migrations: EF rebuilds the table from the migration's Designer model, so hand-editing `Up` does not change the rebuild. Change the model or configuration and regenerate the migration instead.
- SQLite foreign keys: `Program.cs` forces `Foreign Keys=True` on the connection string, so every connection runs `PRAGMA foreign_keys = 1` (ADR-0008). Don't remove it. `Todos.ContactId` is a foreign key to `Contacts` with `ON DELETE SET NULL`, and the contact delete is a single `ExecuteDeleteAsync`; keep it that way so the unlink is atomic. **Never write a migration that rebuilds `Contacts`** (for example `AlterColumn` on a contact column): the rebuild's `DROP TABLE` unlinks every to-do. A spec that needs one must first add a test that linked to-dos survive it and choose a safe technique (ADR-0008).
- Constraint errors: map a specific SQLite extended code to a response through `Data/SqliteErrors.cs` (2067 unique violation, 787 foreign-key violation) and let everything else become a 500. SQLite doesn't say *which* foreign key failed, so the 787 to `contactId` 400 is only correct while `Todos.ContactId` is the only foreign key on `Todos`. Where the database is the arbiter (email uniqueness, contact existence), don't add a pre-check query.
- Timestamps on `Todos` are stored as UTC ticks (`INTEGER`, value converter) so SQL can order and compare them; `Contacts` timestamps stay `TEXT` (ADR-0009). Tests that write `Todos` rows directly must write `DateTimeOffset.UtcTicks`.

## Backend tests (`tests/MicroCrm.Api.Tests/`)

- **xUnit v3**, plain `Assert` (no assertion library unless an ADR adds one).
- `Integration/`: preferred for API acceptance criteria. Use `WebApplicationFactory<Program>`, call real HTTP endpoints with `HttpClient`, and assert status code, headers, and JSON body. Replace the DB with a **named shared-cache in-memory SQLite database**, one per fixture (test class), with a connection per request (per `DbContext`). See ADR-0005. Shared setup lives in `Integration/Infrastructure/` (e.g. `ApiFactory`).
- `Unit/`: pure domain logic (entity rules, paging math) with no host.
- Naming: `Method_Scenario_Expected_ACnnn`. One behavior per test; Arrange/Act/Assert.
- Pass `TestContext.Current.CancellationToken` to async calls.
- Use `FakeTimeProvider` (Microsoft.Extensions.TimeProvider.Testing) when time matters.

## Frontend (`web/`)

```
web/src/
  main.tsx      providers (QueryClientProvider, BrowserRouter) and mount
  App.tsx       the one <Routes> declaration
  api/          client.ts (fetch wrapper, ProblemDetails → ApiError), types.ts (DTOs mirroring the API)
  features/
    contacts/   XxxPage.tsx (one per route), ContactForm.tsx, other components, useContacts.ts (TanStack Query hooks),
                pure modules (listParams.ts, contactFormRules.ts, contactFormErrors.ts, contactName.ts, contactNotices.ts),
                XxxPage.module.css, co-located tests
    todos/      ContactTodosSection.tsx, TodoItem.tsx, AddTodoForm.tsx, useTodos.ts (hooks, `todoKeys`),
                pure modules (todoFormRules.ts, todoFormErrors.ts, todoText.ts); a feature used by a page of
                another feature (the contact page) is imported from here, not copied
  components/   shared presentational components and their CSS modules (AppLayout, Pagination, NotFoundPage,
                ErrorAlert, ModalDialog, FieldError.module.css)
  lib/          shared helpers: validationMessages.ts (the ADR-0006 texts, once; exception: `INVALID_DATE` is `Must be a valid date.`, deliberately unlike the API's `... in YYYY-MM-DD format.` because the native date picker shows the locale's format; server 400 messages are still shown verbatim), notice.ts + useNoticeHere.ts
                (one-off notices), queryClient.ts (retry policy, `createQueryClient`)
  test/         setup.ts, renderWithProviders.tsx, deferred.ts, msw/ (handlers, server, fixtures, problems, requests, contactHandlers)
```

- Naming: components and pages are `PascalCase.tsx`; hooks are `useXxx.ts`; pure modules are `camelCase.ts`; CSS modules sit next to their component as `Component.module.css`; a test sits next to its subject as `Subject.test.ts(x)`. When one subject has several test files, add a suffix (`ContactsPage.search.test.tsx`).
- Put logic in pure modules (address parsing, form rules, error mapping) with their own unit tests; keep components thin.
- **Routing:** React Router in **declarative mode only** (`<BrowserRouter>`, `<Routes>`/`<Route>`, `<Navigate>`, `<Link>`, `useSearchParams`, `useNavigate`, `useLocation`). No data or framework mode (`createBrowserRouter`, `RouterProvider`, loaders, actions, `@react-router/dev`) and no `react-router-dom`. Server state stays in TanStack Query. See ADR-0010.
- List state (search term, page) lives in the query string and is parsed and validated in a pure module, not in `useState`.
- **Errors:** `api/client.ts` throws `ApiError` with `kind`: `validation` (400 with a well-formed `errors` dictionary), `conflict` (409), or `unexpected` (everything else: other statuses, a 400 without `errors`, an unreadable success body, or a network failure). An aborted request rethrows the `AbortError`. Components and pure modules branch on `kind` and never inspect `fetch` responses. Its message is fixed per status and never contains request or response values.
- **Not found:** a 404 is `kind: 'unexpected'` with `status: 404`. Pages and error mappers recognize it with `isNotFound(error)` (`api/client.ts`), never by reading `status` themselves. The client offers `apiGet`, `apiPost`, `apiPut` and `apiDelete`. A **204** response has no body: the call resolves with `undefined` without reading it (any method). `apiDelete` sends no body and no `Content-Type`.
- **Notices (one-off confirmations):** a notice travels in **history state**, `{ notice: string }` built with `noticeState(text)` (`lib/notice.ts`), set by the `navigate(..., { state })` that ends an action. `AppLayout` renders the one always-present `role="status"` region named "Notifications" and reads the notice with `readNotice(location.state)`, which accepts only a non-empty string `notice`. Leaving the page drops the notice by construction. To show a notice without changing page (a to-do added), call the function from `useNoticeHere()`: a replace navigation to the current address with a new `location.key`, so a repeated identical notice is announced again. Notice texts are built in pure modules (`contactNotices.ts`, `todoText.ts`). A page-level loading indicator is also a `role="status"`, so tests scope it to `main` (see Frontend tests).
- **Error alerts:** every `role="alert"` is rendered by `components/ErrorAlert.tsx`, which holds the one error style (error colour, spacing, no extra paragraph margins). Don't write `role="alert"` anywhere else. `ErrorAlert` accepts the optional `tabIndex` and `ref` props only for the to-dos section's "This to-do no longer exists." alert, which takes focus by script (`tabIndex={-1}`); every other alert is not focusable.
- **Modal dialogs:** use `components/ModalDialog.tsx` (ADR-0011): no `<dialog>`, no `window.confirm`, no dialog library. It makes the rest of `document.body` `inert`, focuses `initialFocusRef`, wraps Tab, and ignores Escape while `dismissible` is false. Only one dialog may be open at a time.

- TypeScript strict; no `any`, no non-null `!` without a comment explaining why.
- Function components + hooks. Server state lives in **TanStack Query** (`useQuery`/`useMutation`). Local UI state lives in `useState`. No global store unless an ADR adds one.
- **Query keys** come from one key factory per feature, hierarchical so a family can be dropped by prefix: `contactKeys` (`['contacts']`, lists `['contacts', 'list', { page, search }]`, one contact `['contacts', 'detail', id]`) in `useContacts.ts` and `todoKeys` (`['todos']`, a contact's to-dos `['todos', 'contact', id]`) in `useTodos.ts`. Don't write key arrays inline.
- **Key by the route id.** Cache reads and writes use the `id` from the address (`useParams`), never the `id` in an API response, because the two can differ in letter case (a GUID in the address may be upper case) and a write under the wrong key is silently lost. Ids are `encodeURIComponent`-ed in every URL and link.
- **Mutation callbacks don't return or await promises.** A hook-level `onSuccess` that returns a promise (for example `invalidateQueries`) holds the mutation in `isPending` until the refetch settles, so a slow reload keeps the form on "Adding…" after the item exists. Start the refetch with `void queryClient.invalidateQueries(...)`. Prefer `removeQueries` (the next mount loads fresh) when a cached list must never be shown stale. When an action navigates away and clears caches, navigate first and then remove, in one synchronous callback, so the page that is going away doesn't refetch what was just removed.
- **Retry policy and the query client.** `main.tsx` builds its client with `createQueryClient()` (`lib/queryClient.ts`): queries use `shouldRetryQuery` (no retry for a 4xx `ApiError`, at most one retry for anything else); mutations are never retried (TanStack's default), so a failed save is never sent twice. Queries whose result can be "not found" (`useContact`, `useContactTodos`) set `refetchOnWindowFocus` and `refetchOnReconnect` to `refetchUnlessNotFound`, so a focus or reconnect refetch doesn't turn a settled 404 back into loading.
- **Page state rules.** A detail page shows, first match wins: not found, loading (`isFetching` with no data or after an error), error with "Try again", then the content. Contact pages share this through `contactLoadState` (`ContactLoadState.tsx`). A **form page** (edit) is data first instead: once the data exists the form stays mounted whatever a background refetch does, so typed values are never reset; the form reads `initialValues` once on mount.
- All HTTP goes through `api/client.ts` using relative `/api/...` URLs (Vite proxies in dev).
- Accessible by default: real `<button>`, `<label htmlFor>`, form errors linked with `aria-describedby`.
- Styling: plain CSS modules until a spec or ADR says otherwise.

## Frontend tests

- **Vitest + React Testing Library + user-event**, co-located as `Component.test.tsx`.
- Query by role, label, or text the way a user would (`getByRole('button', { name: /save/i })`). Never by class or test id unless there's no accessible alternative.
- Mock the network with **MSW** (`web/src/test/msw/`), not by mocking `fetch` or hooks. Each test overrides handlers for its scenario (`server.use(...)`), including error responses shaped as ProblemDetails.
- Render through `renderWithProviders(ui, { route, routeState, queryClient })` from `web/src/test/`: a fresh `QueryClient` per test with `retry: false` (pass `createQueryClient()` only to test the app's own retry policy) and a `MemoryRouter` starting at `route` (default `/`) whose first entry carries `routeState` as its history state (how a notice test starts on a page that shows one). Page tests render `<App />` at a route. It returns the Testing Library result plus `user` (user-event), `queryClient`, `getLocation()` (`{ pathname, search, state }`), and `goBack()` (browser Back).
- `web/src/test/setup.ts` starts MSW with `onUnhandledRequest: 'error'`, so a request without a handler fails the test.
- Test helpers: `msw/problems.ts` builds ProblemDetails responses (`problemJson`, `validationProblem`, `conflictProblem`); `msw/fixtures.ts` builds data (`aContact`, `contactsPage`, `aTodo`, `todosPage`); `msw/contactHandlers.ts` has `serveContact(contact, { todos? })`, which registers `GET /api/contacts/{id}` and optionally that contact's to-dos; the default handlers answer `GET /api/contacts/:id/todos` with an empty page, but there is **no default** for `GET /api/contacts/:id` (a test registers the contact it expects); `recordRequests()` (`msw/requests.ts`) returns the requests MSW saw (assert on a request body after awaiting the UI outcome); `deferred()` (`deferred.ts`) holds a handler's response open to test loading, saving and late-response states.
- Paste long values with `user.paste(...)` instead of `user.type(...)`.
- **The Notifications region is also a `status`.** Find a page's loading indicator with `within(screen.getByRole('main')).findByRole('status')` (or by its text), and a notice with `within(screen.getByRole('status', { name: 'Notifications' })).findByText(...)`. An unscoped `getByRole('status')` finds two elements.
- **`onUnhandledRequest: 'error'` only logs.** An unhandled request fails the request, which the app may catch and show as an error state, so a test can pass while MSW complained. When adding handlers, run `npm --prefix web test -- --reporter=verbose` and grep the output for `without a matching request handler`.
- **Time zones.** To prove a value isn't shifted by the browser's zone (a `dueDate` string, ADR-0007), run an `it.each` over a zone west of UTC and one east (for example `Pacific/Pago_Pago`, `Pacific/Kiritimati`): set `process.env.TZ` in the test, restore it with `onTestFinished`, and assert `Intl.DateTimeFormat().resolvedOptions().timeZone` first so the test fails loudly when the zone didn't take. This works only on Vitest's default `forks` pool; a runtime `TZ` change has no effect in worker threads or `vmThreads`, so don't change `pool` in `vite.config.ts`.
- **Focus and reconnect refetches.** Trigger them with TanStack's public `focusManager.setFocused(true)` and `onlineManager.setOnline(false)` then `true` (jsdom has no reliable visibility change). Both are global singletons: restore them with `onTestFinished` (`focusManager.setFocused(undefined)`, `onlineManager.setOnline(true)`).
- **Dialogs in jsdom.** jsdom has no `showModal` and doesn't enforce `inert`. Test focus placement, Tab wrap (`user.tab()`, `user.tab({ shift: true })`), Escape, and that elements outside the dialog have an `[inert]` ancestor while it's open and none after. Real-browser modality is a manual check.
- **AC IDs repeat across specs** (each spec numbers its ACs from AC-001), and some files hold tags from more than one spec (`NewContactPage.test.tsx` has spec 004 and spec 005 tags). Grepping an AC ID across `web/src` is ambiguous: find a spec's tests through that spec's `tasks.md` Traceability table, which names the files.
- Run mutation experiments (breaking the code to check a test fails) in a scratch copy of the repo only, never in the working tree.
- Test names end with the AC ID: `it('lists contacts sorted by name [AC-004]')`.
