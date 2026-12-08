# Architecture: MicroCRM

> Living description of the system **as it is**. Maintained by the planner (/plan) and documenter (/document).

**Last updated:** 2026-12-08 (spec 005)

## Overview
MicroCRM lets a user manage **contacts** and **to-dos** (optionally linked to a contact). A React single-page app talks to an ASP.NET Core REST API backed by SQLite.

## Context

```mermaid
flowchart LR
  U[User / browser] --> W["web (React + TS, Vite)"]
  W -- "/api/* (JSON)" --> A["MicroCrm.Api (ASP.NET Core .NET 10)"]
  A --> D[(SQLite via EF Core)]
```

In development, Vite serves the SPA and proxies `/api` to the API on `http://localhost:5080`. Deployment topology is not decided yet (see roadmap).

## Components / modules
| Module | Path | Responsibility | Status |
|---|---|---|---|
| API host | `src/MicroCrm.Api/Program.cs` | Composition root: services, error pipeline, migrate at startup, OpenAPI (Development), `MapContactsEndpoints()`, `MapTodosEndpoints()`; forces `Foreign Keys=True` on the connection string | built |
| Contacts feature | `src/MicroCrm.Api/Features/Contacts/` | `Contact` entity, `ContactDtos`, `ContactInput` (trim + validate), `ContactsEndpoints` (create, get by id, list with paging and search, update, delete) | built (spec 001, 002) |
| Todos feature | `src/MicroCrm.Api/Features/Todos/` | `Todo` entity (`Complete`/`Reopen` rules), `TodoDtos`, `TodoInput` (trim + validate), `TodoListQuery` (paging, `status`, `contactId`), `TodosEndpoints` (create, get by id, list, update, delete, complete, reopen, and `GET /api/contacts/{id}/todos`) | built (spec 003) |
| Data | `src/MicroCrm.Api/Data/` | `AppDbContext`, `ContactConfiguration` (NOCASE collations, unique `Email` index), `TodoConfiguration` (tick converters, FK `ON DELETE SET NULL`, indexes, `CK_Todos_DoneState`), `SqliteErrors` (unique-violation 2067 and foreign-key-violation 787 checks), `Migrations/` | built |
| Common | `src/MicroCrm.Api/Common/` | `Paging.cs` (`ListQuery.Parse`, `PagedResponse<T>`), `LikePattern` (escape for `LIKE ... ESCAPE '\'`), `TextNormalization.TrimToNull` | built |
| Web API client | `web/src/api/` | `client.ts`: the only place that calls `fetch`; `apiGet`/`apiPost`/`apiPut`/`apiDelete` on relative `/api/...` URLs; a 204 resolves with `undefined` (no body read); turns every non-2xx, unreadable body and network failure into one `ApiError` (`kind` `validation` \| `conflict` \| `unexpected`, status, parsed ProblemDetails, field errors); `isNotFound(error)` recognizes a 404 (kind `unexpected`, status 404). `types.ts`: hand-written DTOs (`Contact`, `Todo`, requests) | built (spec 004, 005) |
| Web routing and shell | `web/src/main.tsx`, `App.tsx`, `components/AppLayout.tsx` | React Router declarative mode (ADR-0010): `main.tsx` wraps `<App />` in `BrowserRouter` and a `QueryClientProvider` whose client comes from `createQueryClient()`; `App.tsx` declares the only `<Routes>` (see Web routes), all inside the `AppLayout` route: header, nav, and the always-present Notifications region (`role="status"`, name "Notifications") above `<main>` | built (spec 004, 005) |
| Web contacts feature | `web/src/features/contacts/` | Pages `ContactsPage` (list, search, paging; state in the address; Name links to the contact), `NewContactPage`, `ContactDetailPage` (contact, to-dos section, delete dialog), `EditContactPage`; `ContactForm` (create and edit, `initialValues`), `ContactDetails`, `ContactNotFound`, `ContactLoadState.tsx` (`contactLoadState`: not found, loading, or load error, shared by detail and edit), `DeleteContactDialog`; `useContacts.ts` (`contactKeys`, `useContactsList`, `useContact`, `useCreateContact`, `useUpdateContact`, `useDeleteContact`); pure modules `listParams`, `contactFormRules`, `contactFormErrors`, `contactName`, `contactNotices`; plain CSS modules | built (spec 004, 005) |
| Web to-dos feature | `web/src/features/todos/` | `ContactTodosSection` (heading, add form, then loading / error / empty / list; section-level alert for complete/reopen), `TodoItem` (checkbox per to-do, own mutation), `AddTodoForm`; `useTodos.ts` (`todoKeys`, `useContactTodos`, `useCreateTodo`, `useSetTodoDone`); pure modules `todoFormRules`, `todoFormErrors`, `todoText`. Used by the contact detail page; spec 006 reuses it | built (spec 005) |
| Web components and lib | `web/src/components/`, `web/src/lib/` | Shared presentational pieces: `AppLayout`, `Pagination`, `NotFoundPage`, `ErrorAlert` (the one `role="alert"` style), `ModalDialog` (ADR-0011), `FieldError.module.css`. `lib/validationMessages.ts` (ADR-0006 texts, once), `lib/notice.ts` + `lib/useNoticeHere.ts` (notice in history state), `lib/queryClient.ts` (`shouldRetryQuery`, `refetchUnlessNotFound`, `createQueryClient`) | built (spec 004, 005) |
| Web test utilities | `web/src/test/` | `setup.ts` (MSW server, `onUnhandledRequest: 'error'`), `msw/` (`handlers`, `server`, `fixtures` incl. `aTodo`/`todosPage`, `problems`, `requests`, `contactHandlers` with `serveContact`), `renderWithProviders.tsx` (`routeState`), `deferred.ts` | built (spec 004, 005) |

### Error pipeline (Program.cs, all environments)
`AddProblemDetails()` -> `UseExceptionHandler()` -> `UseStatusCodePages()`, with `RouteHandlerOptions.ThrowOnBadRequest = false`.
- Unhandled exceptions become a 500 problem+json with no exception details.
- Empty 4xx/5xx responses (unmatched route, `NotFound`, body-binding 400, 405, 415) are turned into problem+json by status code pages.
- Field validation uses `TypedResults.ValidationProblem` (400 with `errors`); duplicate email uses `TypedResults.Problem(409)`.
See ADR-0004.

### Persistence
SQLite via EF Core; connection string `ConnectionStrings:MicroCrm` (`Data Source=microcrm.db`). Migrations (`CreateContacts`, `AddContactEmailUniqueIndex`, `AddContactNameCollation`, `CreateTodos`) are applied at startup with `Database.MigrateAsync()`. Revisit before any deployment. Text matching, uniqueness and ordering are case-insensitive for ASCII only (ADR-0003). `Program.cs` builds the connection string with `SqliteConnectionStringBuilder { ForeignKeys = true }`, so every connection enforces foreign keys whatever the configuration or native SQLite build says (ADR-0008).

## Data model
**Contact** (table `Contacts`)

| Column | Type | Notes |
|---|---|---|
| `Id` | Guid (v7) | primary key, assigned by the API |
| `FirstName` | text, required | NOCASE collation |
| `LastName` | text, null | NOCASE collation |
| `Email` | text, null | NOCASE collation, unique index `IX_Contacts_Email` (many NULLs allowed) |
| `Phone`, `Company`, `Notes` | text, null | free text |
| `CreatedAt`, `UpdatedAt` | DateTimeOffset (UTC) | from `TimeProvider`; equal on creation |

Max lengths (100/100/254/50/200/4000) are enforced in `ContactInput`, not in the database.

**Todo** (table `Todos`, migration `CreateTodos`)

| Column | Type | Notes |
|---|---|---|
| `Id` | Guid (v7) | primary key, assigned by the API |
| `Title` | text, required | max 200, enforced in `TodoInput` |
| `Notes` | text, null | max 4000, enforced in `TodoInput` |
| `DueDate` | `DateOnly`, null | `TEXT` `yyyy-MM-dd`; sorts as text (ADR-0007) |
| `ContactId` | Guid, null | FK `FK_Todos_Contacts_ContactId` to `Contacts(Id)`, **`ON DELETE SET NULL`**; index `IX_Todos_ContactId` |
| `IsDone` | bool | `INTEGER`; `CK_Todos_DoneState` makes `IsDone` and `CompletedAt IS NOT NULL` agree |
| `CompletedAt`, `CreatedAt`, `UpdatedAt` | `DateTimeOffset` (UTC), stored as **`INTEGER` UTC ticks** | value converter; `CompletedAt` null while open; `CreatedAt` = `UpdatedAt` on creation (ADR-0009) |

Index `IX_Todos_IsDone_DueDate` (`IsDone`, `DueDate`) exists for the status filters. `Contact` has no navigation property, so contact responses are unchanged. Contact deletion unlinks the contact's to-dos in the database (see flows); the database is the arbiter of "contact exists" for to-do writes.

## Web routes and data flow
| Address | Page |
|---|---|
| `/` | redirect (replace) to `/contacts` |
| `/contacts?search=&page=` | contacts list; the search term and page live in the query string (page size fixed at 20) |
| `/contacts/new` | create form |
| `/contacts/:id` | contact detail: details, Edit link, Delete contact, and that contact's to-dos (list, add, complete/reopen) |
| `/contacts/:id/edit` | edit form, prefilled |
| anything else | "Page not found" (including `/contacts/{id}/whatever`) |

`:id` is whatever is in the address; an id that isn't a GUID reaches the API, which answers 404, and the page shows "Contact not found". `contacts/new` is a static segment, so it outranks `:id`.

List flow: address -> `readListParams` (trim, validate; invalid page falls back to 1) -> `useContactsList` with key `['contacts', { page, search }]` -> `apiGet` -> `GET /api/contacts?page&pageSize=20[&search]`. A search or page change pushes a history entry, so Back restores the view. An over-long search term (over 254 after trimming) in the address shows the max-length message and sends no request.

Create flow: `validateContactForm` (mirrors `ContactInput`) -> `apiPost` `POST /api/contacts` -> on success `removeQueries(contactKeys.all)` and `navigate('/contacts/{newId}', { replace: true, state: noticeState(...) })`, so Back skips the create form, the detail page shows `Contact "{name}" created.` in the Notifications region, and the list mounts loading when next opened. On failure `ApiError` -> `contactFormErrors` -> field errors (400 with `errors`, 409 shown as the fixed text `A contact with this email already exists.` under Email) or a form-level alert (anything else). Cancel is disabled (`aria-disabled`, navigation prevented) while the request is in flight. Email is `type="email"` with `noValidate`, so only the app's own messages show.

Query keys (all from key factories, see conventions): `['contacts', 'list', { page, search }]`, `['contacts', 'detail', id]`, `['todos', 'contact', id]`. Cache rules, keyed by the **route** id:

| Event | Cache action |
|---|---|
| Create succeeds | `removeQueries(['contacts'])`, then navigate |
| Update succeeds | hook: `setQueryData(detail(id), updated)` and `removeQueries(['contacts', 'list'])`; the edit page's per-call `onSuccess` then navigates (replace) to the detail page with the updated notice |
| Delete succeeds or 404s | `useDeleteContact(id, onDeleted)`: `onDeleted` navigates to `/contacts` (replace, deleted notice) first, then in the same synchronous `onSuccess` `removeQueries(['contacts'])` and `removeQueries(['todos'])`. A 404 counts as success (already deleted). The "navigate first" order is checked by inspection: `removeQueries` doesn't notify observers, so a test can't see it |
| To-do added | `void invalidateQueries(['todos', 'contact', id])` (not awaited, so a slow reload can't hold the form on "Adding…") |
| Complete/reopen 200 | `setQueryData` replaces the item with the response (no optimistic change); if a to-dos fetch for that key is in flight, `void invalidateQueries` restarts it so its older answer can't overwrite the new state |
| Complete/reopen 404 | `void invalidateQueries(['todos', 'contact', id])` so the deleted to-do drops out |

Detail flow (`/contacts/:id`): `useContact(id)` -> `GET /api/contacts/{id}`; `useContactTodos(id)` (enabled once the contact has loaded) -> `GET /api/contacts/{id}/todos?page=1&pageSize=100`, no `status`, open and done mixed in the API's order. The page is **error first**: `contactLoadState` shows Contact not found (contact 404, or a to-dos 404 for a deleted contact), `Loading contact…`, or the load error with "Try again", otherwise the content. The to-dos section shows, in order, the `To-dos` heading, the add form (in every state), the section alert, then loading / error with "Try again" / empty / count and list. `dueDate` is shown as the returned `YYYY-MM-DD` string (`Due 2026-03-01`), never through `Date`, so it is the same in every time zone. No overdue marker (spec 006 decides).

Edit flow (`/contacts/:id/edit`): the page is **data first**: once `useContact` has data, `ContactForm` stays mounted (with `initialValues` read once) whatever a background refetch does, so typed values survive. Before that it shows the same loading / not found / error states through `contactLoadState`. Save sends a full-replace `PUT /api/contacts/{id}` with all six trimmed fields, even when nothing changed; 400 / 409 / 404 (contact gone, with a link to the list) / other failures map through `toContactFormErrors(error, 'update')`; success replaces the edit page with the detail page and shows the updated notice.

Add to-do flow: `validateTodoForm` (title required, at most 200; due date a real `YYYY-MM-DD` day, and an incomplete native date entry, which the browser reports as `badInput`, is rejected rather than dropped) -> `POST /api/todos` with `title`, `notes: null`, `dueDate`, `contactId` -> on 201: clear the form, focus Title, `useNoticeHere()` shows `To-do "{title}" added.`, refetch. A 400 `contactId` entry means the contact is gone (alert with a link to the list; the API's message is never shown); `title`/`dueDate` messages show under their fields; other keys in an alert.

Complete/reopen flow: each `TodoItem` owns its mutation (`POST /api/todos/{id}/complete|reopen`, no body), so only that checkbox is disabled while pending. The box changes only after the 200. On settling, focus returns to the checkbox if it fell to `body`; on a 404 the section's "This to-do no longer exists." alert takes focus instead. The section shows only the latest failure; a success also clears it (known follow-up, see Known risks).

Delete flow: "Delete contact" opens `DeleteContactDialog` (`ModalDialog`, ADR-0011) with focus on Cancel. Delete sends `DELETE /api/contacts/{id}`; while pending both buttons are disabled, it reads `Deleting…` and Escape is ignored; on failure the dialog stays open with an alert. The API unlinks the contact's to-dos (`ContactId` becomes null, ADR-0008), which the dialog text promises.

Notices: an action's `navigate(..., { state: noticeState(text) })` puts `{ notice }` in history state; `AppLayout` renders it inside the always-present `role="status"` "Notifications" region through `readNotice` (a malformed state shows nothing). Any other navigation has no such state, so the notice is gone. The `<p>` is keyed by `location.key`, so a repeated identical notice is announced again.

Retry policy: `createQueryClient()` gives queries `shouldRetryQuery` (no retry on a 4xx, one retry otherwise, so a failed load shows its error after about 1 s, not 7 s) and leaves mutations at TanStack's default (no retry). `useContact` and `useContactTodos` don't refetch on focus or reconnect while their last error is a 404 (`refetchUnlessNotFound`).

## Key flows
- **Create:** `ContactInput.Parse` -> insert -> unique-violation (SQLite 2067) maps to 409.
- **Update (`PUT /api/contacts/{id}`, full replace):** body binding (400, plain ProblemDetails) -> `ContactInput.Parse(UpdateContactRequest)` (400 with `errors`; shares one core with create) -> tracked lookup (404) -> assign all six fields, `UpdatedAt = TimeProvider` now -> `SaveChangesAsync`. On save: `DbUpdateConcurrencyException` (deleted in between) -> 404; unique violation (SQLite 2067) -> 409; anything else -> 500 via the exception handler. `id` and `createdAt` never change.
- **Delete (`DELETE /api/contacts/{id}`):** a single `ExecuteDeleteAsync`; 0 rows affected -> 404, otherwise 204. No read-then-delete, so concurrent deletes give exactly one 204. The FK `ON DELETE SET NULL` runs inside that statement, so removal and unlink are one atomic change on every delete path (spec 002 Decision, ADR-0008); the to-do's other fields, including `updatedAt`, are untouched.
- **List (contacts):** `ListQuery.Parse` -> filter (escaped `LIKE` on first name, last name, email) -> count -> order (last name nulls last, first name, id) -> skip/take.
- **Create to-do (`POST /api/todos`):** `TodoInput.Parse` (400 with `errors`; `dueDate` is parsed as a string with `DateOnly.TryParseExact("yyyy-MM-dd")`) -> insert with `isDone = false` -> `SaveChangesAsync`. There is **no contact pre-check**: a `DbUpdateException` whose inner `SqliteException` has extended code **787** maps to 400 `contactId: ["Must refer to an existing contact."]`, including when the contact is deleted concurrently. Other constraint failures stay 500. Field errors win: an unknown contact is reported only when every field rule passes.
- **Update to-do (`PUT /api/todos/{id}`, full replace):** body binding (400) -> `TodoInput.Parse` (400) -> tracked lookup (404) -> assign the four editable fields and `UpdatedAt` -> mark `ContactId` modified (so the FK is re-checked even if unchanged) -> save. `DbUpdateConcurrencyException` (deleted in between) -> 404 (caught before the 787 check); 787 -> the same `contactId` 400. `id`, `createdAt`, `isDone`, `completedAt` never change.
- **Complete / reopen (`POST /api/todos/{id}/complete|reopen`):** tracked lookup (404) -> `Todo.Complete/Reopen(now)` returns whether anything changed -> save only if it did, so a repeat is a 200 no-op that keeps `completedAt` and `updatedAt`. Deleted in between -> 404. Request bodies are ignored.
- **Delete to-do:** a single `ExecuteDeleteAsync`; 0 rows -> 404, otherwise 204 (no read-then-delete, so concurrent deletes give exactly one 204).
- **Lists (`GET /api/todos`, `GET /api/contacts/{id}/todos`):** `TodoListQuery.Parse` (paging via the shared `ListQuery` rules; `status` trimmed, case-insensitive, one of open/done/overdue; `contactId` a GUID) -> 400 with every offending parameter -> (nested only) contact lookup, 404 if missing -> filter -> `COUNT` -> order by due date (none last), `createdAt`, `id` -> skip/take. `contactId` is ignored on the nested route. A well-formed `contactId` matching no contact gives an empty page on the global list.
- **Status filters:** `open` = `NOT IsDone`, `done` = `IsDone`, `overdue` = open, `DueDate` not null and `DueDate < today`, where *today* is `DateOnly.FromDateTime(TimeProvider.GetUtcNow().UtcDateTime)` computed per request. A to-do due today is not overdue; for users west of UTC a to-do turns overdue in the evening of its due date (ADR-0007).

## Cross-cutting concerns
- **Errors:** ProblemDetails everywhere (API); `api/client.ts` converts them to typed errors (web).
- **Validation:** plain `Parse` functions that trim first (API, ADR-0004); inline form validation mirroring API rules (web: `contactFormRules.ts`, texts in `lib/validationMessages.ts`). The API is the source of truth.
- **Time:** `TimeProvider` injected; all timestamps UTC. A to-do's `dueDate` is a calendar day (`DateOnly`), not an instant.
- **Auth:** none in v1 (single-user, local). Revisit before any deployment.

## Testing strategy
| Layer | Framework | Location | What it covers |
|---|---|---|---|
| API integration | xUnit v3 + WebApplicationFactory + named shared-cache in-memory SQLite (ADR-0005) | `tests/MicroCrm.Api.Tests/Integration/` | HTTP contract per AC: status, headers, body, persistence |
| API unit | xUnit v3 | `tests/MicroCrm.Api.Tests/Unit/` | Pure rules: `ContactInput`, `TodoInput`, `TodoListQuery`, `Todo`, `ListQuery`, `LikePattern` |
| Web component | Vitest + Testing Library + user-event + MSW | `web/src/**/*.test.tsx` | UI behavior per AC against mocked API; page tests render `<App />` through `renderWithProviders` (`MemoryRouter`, fresh `QueryClient`, optional `routeState`). 571 tests in 26 files after spec 005 |
| Web unit | Vitest | `web/src/**/*.test.ts` | Pure modules: `listParams`, `contactFormRules`, `contactFormErrors`, `contactName`, `todoFormRules`, `todoFormErrors`, `todoText`, `notice`, `api/client`, `lib/queryClient` |
| End-to-end | (later) Playwright | `web/e2e/` | A few critical journeys across both tiers |

## Known risks & tech debt
- **Foreign keys can be switched off outside the API.** AC-066 holds for every connection opened through Microsoft.Data.Sqlite with the bundled native library, because `Program.cs` forces `Foreign Keys=True`. A tool that opens `microcrm.db` with foreign keys off (the `sqlite3` CLI without `PRAGMA foreign_keys = ON`, or a different native SQLite) can delete a contact and leave dangling `ContactId` values, and can insert a dangling link. A connection string with `Foreign Keys=False` in `ConnectionStrings:MicroCrm` is overridden by the API.
- **Migration-rebuild hazard (ADR-0008).** A migration that rebuilds `Contacts` (for example `AlterColumn` on a contact column; SQLite rebuilds the table) runs `DROP TABLE Contacts` inside the migration transaction, where `PRAGMA foreign_keys = 0` is ignored, and the implicit delete fires `ON DELETE SET NULL` on every to-do. Any future spec that alters `Contacts` must first add a test that linked to-dos survive the migration and use a safe technique (hand-written migration that disables foreign keys outside the transaction, or save and restore the links). This is also why `Contacts` timestamps were not moved to ticks (ADR-0009).
- **The 787 mapping assumes one foreign key on `Todos`.** SQLite reports that a foreign key failed, not which one. If `Todos` gains a second FK, the 787 to `contactId` 400 mapping in `TodosEndpoints` must be revisited.
- **Log noise on expected 400/409.** EF Core logs a `fail:` entry with a stack trace (`Microsoft.EntityFrameworkCore.Update`) for every expected unknown-contact 400 and duplicate-email 409. No values are logged (parameters show as `'?'`). Consider filtering that category if it matters.
- The status filters scan `Todos` rather than seek `IX_Todos_IsDone_DueDate`, because EF Core emits `NOT ("IsDone")`; without `ANALYZE` SQLite scans. Measured with 10,000 to-dos the slowest request took 31.5 ms (NFR-003 limit 500 ms), so nothing to do until a measured need.
- Spec 001's `AlterColumn` migrations log an EF Core warning at startup on a fresh database: "PRAGMA foreign_keys = 0 cannot be executed in a transaction". It is harmless for the local SQLite file; ignore it.
- **Notices live in history state.** The entry keeps the notice, so a reload or Back to that entry shows it again (accepted). A navigation to another address has none.
- **Concurrent to-do toggles and the section alert.** A successful complete/reopen clears the section's alert, so if toggle B fails while A is pending and A then succeeds, B's failure alert disappears (the checkbox still shows the true state). Roadmap follow-up; fix test-first when spec 006 reuses the section.
- **`Content-Type` without a body.** The shared POST path sends `Content-Type: application/json` even when there is no body (complete/reopen). Harmless with this API; a stricter server or proxy could reject it. Roadmap follow-up.
- **Contact pages show at most 100 to-dos.** One request, `Showing {n} of {total} to-dos.` beyond that; no paging until spec 006's to-dos page.
- **Last-write-wins edits.** The edit form overwrites changes made elsewhere since the page loaded; only a deleted contact is detected (spec 002 has no concurrency control).
- **Real-browser modality is checked by hand.** jsdom doesn't enforce `inert`; tests assert the attribute. The delete dialog's mouse and screen-reader behavior is spec 005's NFR-008 manual check (pending).
- **Production hosting needs an `index.html` fallback.** Deep links such as `/contacts/new` only work when the host serves `index.html` for unknown paths (the Vite dev server does). Deployment isn't decided (ADR-0010).
- **JS and .NET whitespace differ.** The client rules use JS `trim()` and `\s`; the API uses .NET `Trim()` and `char.IsWhiteSpace`. They disagree on a few exotic characters (for example U+0085 and U+FEFF). The API stays the source of truth and its field errors are shown (AC-040). Lengths are UTF-16 code units on both sides.
- Frontend DTO types are hand-written and can drift from the API. Mitigation: reviewer checks both sides for API tasks; consider OpenAPI type generation later (ADR).

## Decisions
See `docs/adr/`, especially ADR-0002 (stack), ADR-0003 (case-insensitive SQLite), ADR-0004 (validation and errors), ADR-0005 (test database), ADR-0006 (validation message style), ADR-0007 (date-only `dueDate`), ADR-0008 (contact link enforced by a foreign key), ADR-0009 (to-do timestamps as UTC ticks), ADR-0010 (client-side routing with React Router, declarative mode), ADR-0011 (accessible modal dialog without a dependency).
