# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versioning: [SemVer](https://semver.org/).

## [Unreleased]
### Added
- Spec 005 (Web: contact detail, edit, delete, and that contact's to-dos), web only; no API change:
  - New pages: `/contacts/{id}` (contact detail) and `/contacts/{id}/edit` (edit). In the list, each contact's name is now a link to its page. An id that doesn't exist, or isn't a GUID, shows "Contact not found" with a link to the list.
  - Contact detail shows First name, Last name, Email, Phone, Company and Notes (`Not set` for an empty value) with Edit and Delete contact. A failed load shows an error with "Try again".
  - The contact's to-dos (`GET /api/contacts/{id}/todos?page=1&pageSize=100`) are listed in the API's order, open and done together, with a checkbox per to-do, `Due YYYY-MM-DD` exactly as returned (no time-zone shift), a count (`3 to-dos`, or `Showing 100 of 150 to-dos.` when more exist) and its own loading, empty and error states. No notes or overdue marker yet (spec 006).
  - Add a to-do on the contact page (Title required up to 200 characters, optional Due date with the native date picker; an incomplete date is rejected with `Must be a valid date.`; the API's own message, `Must be a valid date in YYYY-MM-DD format.`, is unchanged and shown verbatim on a server 400). The new to-do is linked to the contact; `To-do "{title}" added.` is announced. Ticking a checkbox sends `POST /api/todos/{id}/complete` or `/reopen` and the box changes when the API answers; a to-do deleted elsewhere shows `This to-do no longer exists.` and drops out.
  - Edit form (`/contacts/{id}/edit`) is the create form prefilled, with the same rules and messages. Save sends a full-replace `PUT /api/contacts/{id}`; a 409 shows `A contact with this email already exists.` under Email, and a contact deleted meanwhile shows an alert with a link to the list. Typed values survive background refetches. Success returns to the contact with `Contact "{name}" updated.`.
  - Delete contact opens an accessible confirmation dialog (`Delete "{name}"?`, "Their to-dos will be kept but will no longer be linked to a contact."). Focus starts on Cancel, Tab stays inside, Escape closes it (not while deleting). On success the app goes to the list with `Contact "{name}" deleted.`; a contact that was already gone is treated the same way.
  - Notifications: the shell always renders a `status` region named "Notifications"; created, updated, deleted and to-do-added confirmations appear there and disappear when you navigate.
  - Every error alert now shares one style (`ErrorAlert`), including the list's load error and the create form's alert.
  - Web internals: `api/client.ts` gains `apiPut`, `apiDelete`, 204 handling and `isNotFound`; new `features/todos/`, `ModalDialog` (ADR-0011, no new dependency), `lib/notice.ts`, `lib/useNoticeHere.ts`, `lib/queryClient.ts`; query keys are now `['contacts', 'list', ...]`, `['contacts', 'detail', id]`, `['todos', 'contact', id]`. 571 web tests.
  - ADR-0011 (accessible modal dialog without a dependency).
- Spec 004 (Web: contacts list and create form), web only; no API change:
  - The Vite starter page is replaced by a small app with a header and nav. Addresses: `/` redirects to `/contacts`; `/contacts` (list); `/contacts/new` (create); any other address shows "Page not found". Routing uses React Router in declarative mode (ADR-0010, new dependency `react-router` ^8.4.0).
  - Contacts list (`GET /api/contacts`, 20 per page): table sorted as the API returns it, with loading, error (with "Try again"), empty, and no-match states. Search runs on submit (Enter or the Search button), is trimmed, and a blank term clears the filter. The search term and page live in the address (`/contacts?search=ada&page=2`), so reload, sharing and Back restore the view. Invalid `page` values fall back to page 1. A search term over 254 characters after trimming shows `Must be 254 characters or fewer.` and sends no request. Previous/Next paging with `Page {p} of {n}`.
  - Create form (`POST /api/contacts`): First name, Last name, Email, Phone, Company, Notes. Fields are validated on submit with the API's rules and messages (ADR-0006), focus moves to the first invalid field, and errors update live after a failed submit. Valid values are trimmed and sent once (Save shows `Saving…`); Cancel returns to the list without sending.
  - After a successful create the app returns to the list, which reloads, with a confirmation `Contact "{name}" created.`. A server 400 shows its field messages, a 409 shows `A contact with this email already exists.` under Email, and any other failure shows `The contact couldn't be saved. Try again.`; typed values are kept.
  - Web internals: `api/client.ts` is the only code that calls `fetch` and turns failures into `ApiError` (`validation`, `conflict`, `unexpected`); TanStack Query hooks; plain CSS modules; Vitest + Testing Library + MSW test helpers (`renderWithProviders`, `recordRequests`, `deferred`) in `web/src/test/`. 301 web tests.
  - `web/README.md` is now the project's web README (run, test, lint, typecheck, build, `/api` proxy).
- Spec 003 (To-dos API):
  - `POST /api/todos` creates a to-do: 201 with a `Location` header and the to-do. `title` is required (max 200); `notes` (max 4000), `dueDate` and `contactId` are optional. Text is trimmed and blank optional values become `null`. A new to-do is always open; `id`, `createdAt`, `updatedAt`, `isDone` and `completedAt` in the body are ignored.
    - Response members, always present (`null` when empty): `id`, `title`, `notes`, `contactId`, `dueDate`, `isDone`, `completedAt`, `createdAt`, `updatedAt`.
    - `dueDate` is a calendar date sent and returned as exactly `YYYY-MM-DD` (any real date from `0001-01-01` to `9999-12-31`, past dates included). It is the one date that is not an ISO-8601 UTC instant (ADR-0007).
    - Validation errors return 400 with an `errors` dictionary listing every invalid field. A well-formed `contactId` that matches no contact returns 400 with `contactId: ["Must refer to an existing contact."]`, reported only when every field rule passes; a contact deleted concurrently gives the same 400, never 500.
  - `GET /api/todos/{id}`: 200, or 404 for an unknown or non-GUID id.
  - `PUT /api/todos/{id}` replaces `title`, `notes`, `dueDate` and `contactId` (full replace): 200 with the to-do. Omitting an optional field, including `contactId`, sets it to `null`. `id`, `createdAt`, `isDone` and `completedAt` never change; `updatedAt` is set on every successful update.
    - Check order: body 400, field rules 400, to-do not found 404, contact not found 400. An update racing a delete returns 404.
  - `POST /api/todos/{id}/complete` and `POST /api/todos/{id}/reopen`: 200 with the to-do, 404 for an unknown or non-GUID id. They are idempotent: completing a done to-do or reopening an open one changes nothing and keeps `completedAt` and `updatedAt`. Request bodies are ignored. `isDone` and `completedAt` always agree (also enforced by a database CHECK).
  - `DELETE /api/todos/{id}`: 204 with no body, or 404 for an unknown, already deleted or non-GUID id.
  - `GET /api/todos?page=&pageSize=&status=&contactId=` returns `{ items, page, pageSize, totalCount }`.
    - Paging rules and messages are the same as the contacts list (page 1, pageSize 20, at most 100).
    - `status` is trimmed and case-insensitive: `open` (includes overdue), `done`, or `overdue` (open, has a due date, due date before today). Blank means no filter; anything else returns 400 `Must be one of: open, done, overdue.`
    - Today is the UTC calendar date of the server clock, so a to-do due today is not overdue and one turns overdue at midnight UTC.
    - `contactId` must be a GUID (400 `Must be a valid GUID.` otherwise); a GUID that matches no contact returns an empty page.
    - Order: due date ascending (no due date last), then `createdAt`, then `id`. Every parameter error is reported together.
  - `GET /api/contacts/{id}/todos`: the same envelope, paging, `status` filter and order for one contact's to-dos; 404 for an unknown or non-GUID contact (checked after the query parameters, so an invalid parameter gives 400 first).
  - OpenAPI operations `CreateTodo`, `ListTodos`, `GetTodoById`, `UpdateTodo`, `CompleteTodo`, `ReopenTodo`, `DeleteTodo` and `ListContactTodos`, with `application/problem+json` error responses.
  - SQLite `Todos` table (migration `CreateTodos`, applied at startup; `Contacts` is not touched): foreign key `ContactId` to `Contacts(Id)` with `ON DELETE SET NULL`, indexes `IX_Todos_ContactId` and `IX_Todos_IsDone_DueDate`, check constraint `CK_Todos_DoneState`. `CreatedAt`, `UpdatedAt` and `CompletedAt` are stored as UTC ticks (`INTEGER`) so lists can order by them in SQL (ADR-0009).
  - New validation messages (ADR-0006 amended): `Must be a valid date in YYYY-MM-DD format.`, `Must be a valid GUID.`, `Must refer to an existing contact.`, `Must be one of: open, done, overdue.`
  - ADR-0007 (date-only `dueDate`), ADR-0008 (contact link enforced by a foreign key), ADR-0009 (to-do timestamps as UTC ticks).
- Spec 002 (Contacts API: update and delete):
  - `PUT /api/contacts/{id}` replaces a contact (full replace) and returns 200 with the contact; 400 for invalid or unreadable bodies, 404 for an unknown or non-GUID id, 409 for an email used by another contact.
    - Same field rules as create. Optional fields that are omitted, `null` or blank become `null`. `id` and `createdAt` never change (body values are ignored); `updatedAt` is set on every successful update.
    - Check order: body 400, validation 400, not found 404, email conflict 409. A contact never conflicts with its own email (case changes are fine).
    - Concurrent email races return 409, and an update racing a delete returns 404; neither returns 500, and PUT never recreates a deleted contact.
  - `DELETE /api/contacts/{id}` permanently deletes a contact: 204 with no body, or 404 for an unknown, already deleted or non-GUID id. The email can be reused afterwards.
  - OpenAPI operations `UpdateContact` and `DeleteContact`, with `application/problem+json` error responses.
  - ADR-0006 (validation message style). Decision recorded for spec 003: deleting a contact keeps its to-dos and sets their contact link to `null` (see `specs/002-contacts-api-update-delete/spec.md`).
- Spec 001 (Contacts API: create, get by id, list):
  - `POST /api/contacts` returns 201 with a `Location` header and the contact. `firstName` is required. `lastName`, `email`, `phone`, `company` and `notes` are optional.
    - Text is trimmed, and blank optional fields are stored as `null`.
    - Max lengths after trimming: 100/100/254/50/200/4000. Email must have exactly one `@`, text on both sides, and no whitespace.
    - Duplicate emails (ignoring case and surrounding whitespace) return 409. Concurrent duplicates also return 409, never 500.
    - Validation errors return 400 with an `errors` dictionary keyed by camelCase field, listing every invalid field. An unreadable body returns a plain 400 ProblemDetails without `errors`.
  - `GET /api/contacts/{id}` returns 200, or 404 for an unknown or non-GUID id.
  - `GET /api/contacts?page=&pageSize=&search=` returns `{ items, page, pageSize, totalCount }`.
    - Defaults are page 1 and pageSize 20; pageSize is at most 100. Invalid or non-integer values return 400 with an `errors` entry keyed by the parameter name.
    - Order is last name, first name, id, ignoring ASCII case. Contacts without a last name sort last.
    - `search` is a trimmed, case-insensitive substring match on first name, last name or email (max 254 characters). `%`, `_` and `\` match literally.
  - Every 4xx/5xx response is `application/problem+json`. 500 responses never include exception details.
  - OpenAPI operations `CreateContact`, `ListContacts` and `GetContactById` are documented at `/openapi/v1.json` in Development.
  - SQLite persistence (EF Core) with three migrations, applied automatically at API startup:
    - `CreateContacts`
    - `AddContactEmailUniqueIndex`: unique index `IX_Contacts_Email` on `Email` (NOCASE)
    - `AddContactNameCollation`: NOCASE collation on `FirstName` and `LastName` (rebuilds the table)
  - ADR-0003 (case-insensitive text in SQLite), ADR-0004 (validation and error pipeline), ADR-0005 (integration test database).
### Changed
- Spec 005 (web): after creating a contact the app now goes to the new contact's page (replacing the create page in the history, so Back skips the form) with `Contact "{name}" created.`, instead of returning to the list. This supersedes spec 004 AC-045 and replaces AC-046. The contacts list is fetched again the next time it is opened.
- Spec 005 (web): the Email field on the create and edit forms is `type="email"`; the app's own messages are still the only validation shown. Cancel is disabled while a create or update is in progress.
- Spec 005 (web): data loads are retried at most once, and never after a 4xx. A failed list or contact now shows its error after about 1 s instead of about 7 s. Saves, adds, toggles and deletes are never retried.
- Spec 005: spec 004 tests were edited as part of this change (status queries scoped to `main` because of the always-present Notifications region, notice tests moved to `AppLayout.test.tsx`, create tests rewritten for the detail-page landing, Nit 28 rows added). They are recorded in `specs/004-web-contacts-list-create/spec.md`.
- `docs/conventions.md` and `docs/architecture.md` describe the contact, to-do and dialog pieces, notices, query keys, retry policy and the new test techniques.
- ADR-0002 amended: the web lint tool is oxlint (not ESLint), and a client routing row points to ADR-0010. `docs/conventions.md` (Frontend, Frontend tests) and `docs/architecture.md` describe the web app as built.
- Spec 003: deleting a contact now keeps its to-dos and sets their `contactId` to `null`, atomically in the same database statement and on every delete path (enforced by the foreign key; `DELETE /api/contacts/{id}` is unchanged: still 204 or 404, and the to-dos never block it). The to-dos' other fields, including `updatedAt`, don't change.
- Spec 003: the API now forces `Foreign Keys=True` on its SQLite connection string, so foreign keys are enforced even if `ConnectionStrings:MicroCrm` says otherwise.
- `docs/conventions.md`: the JSON row now allows `YYYY-MM-DD` calendar days next to UTC instants; the Errors row lists the new messages; the EF Core section records forced foreign keys, the `Contacts` rebuild hazard, the 787 mapping, and tick timestamps.
- Validation messages follow ADR-0006 (sentence case, ends with a period, doesn't name the field; the `errors` key identifies it). Only the text changed; status codes and keys are the same.
  - Create: `"First name is required."` is now `"Required."`.
  - List: `"'page' must be an integer between 1 and 2147483647."` is now `"Must be an integer between 1 and 2147483647."`; `"'pageSize' must be an integer between 1 and 100."` is now `"Must be an integer between 1 and 100."`; `"'search' must be at most 254 characters."` is now `"Must be 254 characters or fewer."`.
- `docs/conventions.md` Errors row records the message style.
- Removed the template `weatherforecast` sample endpoint.
- `docs/conventions.md` validation and integration-test database lines now match ADR-0004 and ADR-0005.
### Fixed

### Upgrade notes
- **Spec 003 migration:** `CreateTodos` runs at startup and only adds the `Todos` table and its indexes; existing contact data is unchanged. Don't open `microcrm.db` with a tool that has foreign keys off and delete contacts: the to-dos would keep dangling contact ids (see `docs/architecture.md`, Known risks).
- **Existing dev `microcrm.db`:** the `AddContactEmailUniqueIndex` migration fails at startup if the file holds emails that differ only in letter case, because the unique index is case-insensitive. Delete the dev `microcrm.db`, or remove the duplicates by hand, before starting the API. Spec 001 is the first schema, so a file from an earlier scaffold is the only likely case.

### Follow-ups (spec 005, not yet scheduled; see `docs/roadmap.md`)
- The to-dos section's alert is cleared when any toggle succeeds, which can hide another to-do's failure.
- The client sends `Content-Type: application/json` on POSTs that have no body (complete/reopen).
- The harness needs a Bash `PreToolUse` guard (urgent: a subagent deleted the backend source during this build; it was restored from git).
- The owner's NFR-008 manual browser and screen-reader check (spec 005 `tasks.md`, FINAL) was pending at documentation time.

### Follow-ups (spec 004, not yet scheduled; see `docs/roadmap.md`)
- ~~A failed contacts list shows its error after about 7 s in the real app~~ and ~~the create page's Cancel stays enabled while saving~~: resolved by spec 005.
- The `web/public/favicon.svg` is still the Vite logo.
- The owner's manual browser check (spec 004 FINAL review) was pending at documentation time.

### Follow-ups (spec 003, not yet scheduled)
- Any migration that rebuilds `Contacts` (for example `AlterColumn`) will unlink every to-do. Add a survival test and a safe technique first (ADR-0008).
- `TodoListQuery` could use `TextNormalization.TrimToNull` for `status` and `contactId` instead of `Trim()` + `IsNullOrEmpty` (same behavior).
- Shared test helpers: extract the gate/`RunGatedAsync` block (repeated in about 6 test classes) and the raw-SQL helpers on `TodoStoreTests`, plus the NFR-002 `UtcTimestamp` helper, into `Integration/Infrastructure/`.
- EF Core logs a `fail:` entry with a stack trace for each expected unknown-contact 400 and duplicate-email 409. No values leak; consider filtering `Microsoft.EntityFrameworkCore.Update` in `appsettings.json`.

### Follow-ups (spec 001, not yet scheduled)
- Package version drift: `Microsoft.AspNetCore.OpenApi` (API) and `Microsoft.Extensions.TimeProvider.Testing` (tests) are 10.0.0, while the other .NET packages are 10.0.12. Align them in a `chore:` commit with its own test run.
- See also the follow-ups in `specs/001-contacts-api-create-get-list/spec.md` (Implementation notes).
