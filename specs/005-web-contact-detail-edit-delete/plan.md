# 005: Web: contact detail, edit, delete, and that contact's to-dos: Technical plan

**Status:** Planned (approved 2026-12-07)
**Amended 2026-12-07:** owner decision before FINAL (T-09 review, Should-fix 2). A query whose last error is a 404 isn't refetched on window focus or network reconnect. See "Amendment 2026-12-07: a 404 is final for background refetches" and task T-21. No spec change, no new dependency.
**Amended 2026-12-07 (T-10 review, Should-fix 3):** the owner decided the `Add a to-do` form sits **above** the To-dos section body, directly under the `To-dos` heading, so it can be reached without tabbing through up to 100 checkboxes. See "To-dos section" under Rendering rules. No spec change: AC-020 doesn't fix the position.
**Amended 2026-12-08 (T-13 review, Should-fix 1 and a Nit):** (1) after a complete/reopen 200 updates the to-dos cache, a to-dos fetch already in flight for that key is invalidated, so its older response can't overwrite the new state. See "Query keys and cache rules". (2) Recorded as agreed: `useSetTodoDone(contactId, todoId)` is created per item and its variable is a `boolean` (`done`), and the complete/reopen POSTs send no body. See "To-dos hooks". (3) Owner decision: when an item's complete/reopen request settles, on success or failure, focus returns to that item's checkbox. The checkbox is disabled while the request is pending (AC-034), and disabling a focused control drops focus to the page body. On a 404 (AC-035), focus moves instead to the section's `This to-do no longer exists.` alert, which can take focus. Both moves happen only when focus was lost (still on the page body); the owner confirmed both answers on 2026-12-08. See "Complete / reopen". No spec change: this supports AC-034, AC-035 and keyboard use (NFR-007, NFR-008). No new dependency.
**As built (documenter, 2026-12-08):** the build matches this plan except for the wording corrections marked **As built** below (cache split for update and delete, `TodoItemProps`, section alert cleared on success, the order check for delete, shared `contactLoadState`). The behaviour of each was reviewed and approved (see `review.md`, FINAL). The original text is kept; read an **As built** note as the correction.
**Spec:** ./spec.md (Approved 2026-12-07; amended the same day with AC-061)
**ADRs:** ADR-0011 (accessible modal dialog without a dependency), Accepted with this plan (2026-12-07). Builds on ADR-0002 (stack), ADR-0004 (ProblemDetails pipeline), ADR-0006 (message style), ADR-0007 (date-only `dueDate`), ADR-0008 (Unlink on delete), ADR-0010 (React Router, declarative mode).

## Approach
Web only. No API change: every endpoint used here exists (spec Constraints, "API fit"). The plan reuses every spec 004 layer (client, hooks, routing, pages, pure modules) and adds:

1. **Client additions** (`api/client.ts`). `apiPut` and `apiDelete`, and a general rule that a **204** response has no body (the request resolves with `undefined`). A new helper `isNotFound(error)` (an `ApiError` with status 404) lets pages tell "not found" apart from other failures. `ApiErrorKind` stays `validation | conflict | unexpected`: a 404 stays `unexpected`, so the existing client tests keep their meaning (spec 004 tests are not changed by this plan except where the spec says so).
2. **App query configuration** (`lib/queryClient.ts`). A pure retry decision `shouldRetryQuery(failureCount, error)` (no retry for a 4xx `ApiError`, at most one retry otherwise) and a factory `createQueryClient()` that `main.tsx` uses. Both are unit-tested, and one component test renders `<App />` with the app's own client (AC-061). The test providers keep `retry: false`. Mutations keep TanStack's default (no retry).
3. **Notifications region** in the shell (`AppLayout`). One `role="status"` element named "Notifications" sits between the header and `<main>`, present from the first render. A notice travels in **history state** (`{ notice: string }`), set by the `navigate()` that ends an action, and the layout reads it from `useLocation().state` through a type guard. Any navigation to another page creates a new location without that state, so the notice disappears by construction (AC-005). The to-do-added notice (no page change) uses a `replace` navigation to the same address with the notice state. The notice paragraph is keyed by `location.key`, so a repeated identical notice is re-inserted and announced again. This replaces spec 004's list-only `createdContactName` state.
4. **Detail page** `/contacts/:id` (`ContactDetailPage`) with the contact (`useContact`) and a To-dos section (`useContactTodos`, enabled once the contact has loaded). The add form (directly under the `To-dos` heading, above the section body), the complete/reopen checkboxes, and the delete dialog live under it. **Edit page** `/contacts/:id/edit` (`EditContactPage`) reuses `ContactForm` with new `initialValues`.
5. **Shared presentational pieces**: `ErrorAlert` (one style for every `role="alert"`, NFR-006), `ModalDialog` (ADR-0011), and `ContactNotFound` (shared by detail and edit).
6. **To-dos feature folder** `features/todos/` with hooks, the section, the item, the add form, and pure modules (form rules, error mapping, display text), ready for spec 006 to reuse.

**Server state vs. local state.** Contact, contact list, and contact to-dos are TanStack Query state. Form values, client errors, "dismissed server errors", the section's last complete/reopen failure, and "is the delete dialog open" are local `useState`. No global store.

### Query keys and cache rules
```text
contactKeys.all          ['contacts']
contactKeys.lists()      ['contacts', 'list']
contactKeys.list(p)      ['contacts', 'list', { page, search }]     (was ['contacts', { page, search }]; internal change)
contactKeys.detail(id)   ['contacts', 'detail', id]
todoKeys.all             ['todos']
todoKeys.byContact(id)   ['todos', 'contact', id]
```
The list key gains a `'list'` segment so lists can be dropped without touching a contact being shown. The one spec 004 test that uses a key (`ContactsPage.test.tsx`, `invalidateQueries({ queryKey: ['contacts'] })`) still matches by prefix.

| Event | Cache action | Why |
|---|---|---|
| Create succeeds (hook `onSuccess`, unchanged) | `removeQueries(contactKeys.all)`, then navigate | AC-053 (was spec 004 AC-046) |
| Update succeeds (page, one synchronous callback) | `setQueryData(contactKeys.detail(id), updated)`, `removeQueries(contactKeys.lists())`, then `navigate(replace)` | AC-047 shows the saved values at once; AC-048 list refetches. The edit page's own detail query is never removed while mounted, so no stray GET. **As built:** the `setQueryData` and `removeQueries(lists)` are in `useUpdateContact`'s hook-level `onSuccess` (keyed by the route `id`); only the `navigate(replace)` with the updated notice is in the edit page's per-call `onSuccess` |
| Delete succeeds or 404s (page, one synchronous callback) | `navigate('/contacts', replace)`, **then** `removeQueries(contactKeys.all)` and `removeQueries(todoKeys.all)` | AC-058/AC-059. Navigating first means the detail page unmounts without re-rendering against a removed query (no GET of the deleted contact). **As built:** `useDeleteContact(id, onDeleted)`; the dialog passes `onDeleted` (the navigate), and the hook's `onSuccess` calls it first and then removes `contactKeys.all` and `todoKeys.all` in the same synchronous callback (so it still runs if the dialog unmounts mid-request). Whole families are removed because the route id may differ in case from the API's |
| To-do added | `invalidateQueries(todoKeys.byContact(contactId))` | AC-026: the new to-do appears; the list stays shown while refetching |
| Complete/reopen 200 | `setQueryData(todoKeys.byContact(contactId), page => item replaced by the response)`. **Then** (amended 2026-12-08), if a to-dos fetch for that same key is in flight: `if (queryClient.isFetching({ queryKey })) void queryClient.invalidateQueries({ queryKey })`. This uses the default `cancelRefetch` (the in-flight fetch is cancelled and a new one started) and isn't awaited. `queryKey` is `todoKeys.byContact(contactId)` with the route id | AC-032/AC-033: no optimistic change. No refetch in the normal case. Order is unaffected (it doesn't depend on `isDone`). The guard stops a stale in-flight response, for example a focus refetch or the to-do-added invalidation started before the POST answered, from overwriting the updated item. If nothing is in flight, nothing is sent |
| Complete/reopen 404 | `invalidateQueries(todoKeys.byContact(contactId))` | AC-035: the deleted to-do disappears. Focus goes to the section alert (see "Complete / reopen", amended 2026-12-08) |

### Rendering rules
**Detail page** (first match wins):
1. **Not found**: `isNotFound(contact.error) || isNotFound(todos.error)` → `ContactNotFound` (AC-008, AC-018). Checked first so a to-dos 404 replaces a loaded contact.
2. **Loading**: `contact.isFetching && (!contact.data || contact.isError)` → `Loading contact…` (AC-006). Same pattern as the spec 004 list (its review finding 12), so "Try again" shows the loading state.
3. **Error**: `contact.isError` → `ErrorAlert` with `Couldn't load this contact.` and `Try again` → `contact.refetch()` (AC-009, AC-010).
4. **Contact**: heading, details, Edit link, Delete contact button, To-dos section, dialog when open.

**To-dos section**. In DOM order: the `To-dos` heading, then the add form (in every state, AC-020; amended 2026-12-07, it used to come after the body), then the body below. The body is the first matching rule:
1. **Loading**: `todos.isFetching && (!todos.data || todos.isError)` → `Loading to-dos…` (AC-015).
2. **Error** (non-404; a 404 is handled by page rule 1): `ErrorAlert` `Couldn't load to-dos.` + `Try again` → `todos.refetch()` (AC-017).
3. **Empty**: `items.length === 0` → `No to-dos for this contact yet.`, no list, no count (AC-016).
4. **Items**: count text, then the list (AC-013, AC-014).
The section-level complete/reopen alert (AC-035, AC-036) shows whenever set, between the add form and the body (so above the list).

**Edit page** (first match wins). Once the contact has loaded, the form never unmounts, so a background refetch (success, failure, or 404) can't reset what the owner typed (AC-049):
1. `contact.data` → heading `Edit contact` + `ContactForm` with `initialValues` (read once, on mount).
2. `contact.isFetching` → `Loading contact…`.
3. `isNotFound(contact.error)` → `ContactNotFound`.
4. `contact.isError` → the AC-009 alert with `Try again`.

### Form behavior
**Contact form (create and edit).** Unchanged rules, messages, focus, and server-error behavior from spec 004 (its plan, "Form behavior"). Changes:
- `initialValues?: ContactFormValues` prop, read only in the `useState` initializer (AC-037, AC-049). The edit page derives it with `toContactFormValues(contact)` (`null` → `''`).
- Email is `<input type="email">` (AC-054). The form keeps `noValidate`, so the browser never shows its own bubble; jsdom sanitizes an email input's value (strips line breaks and leading/trailing whitespace), so trimming of Email is proven in unit tests (see Test strategy, Q8).
- Cancel stays a `<Link to={cancelTo}>`. While `isSaving`, it gets `aria-disabled="true"` and its `onClick` calls `preventDefault()`, so it doesn't navigate (AC-051). It stays focusable.
- `ContactFormServerErrors` gains an optional `contactGone?: true`. When set, the form shows an `ErrorAlert` with `This contact no longer exists, so your changes can't be saved.` and a `Go to contacts` link (AC-044). The property is **omitted** (not `false`) when not set, so existing `toEqual` unit assertions keep passing.

**Add to-do form.** Same pattern as the contact form, smaller:
- `noValidate`; no `required`/`maxLength` attributes. Title is `aria-required="true"` with a visible `aria-hidden` `*` marker, so its accessible name stays `Title`.
- Due date is `<input type="date">`. When the browser holds an incomplete date, `input.value` is `''` and `input.validity.badInput` is `true`. At submit the form reads `badInput` from the input's ref and passes it to the rule, so an incomplete entry is rejected rather than silently dropped (AC-023, Q5). jsdom can't produce `badInput`, so this branch is proven by the unit test of the rule and the owner's NFR-008 check.
- Validate on submit; after the first failed submit (client or server), fields revalidate as they change; editing a field hides its server error; a new submit hides all previous server errors (AC-030, AC-031). Focus goes to the first errored field in form order (Title, then Due date), in an effect after the render that shows the errors.
- A submit while pending is ignored in the handler as well as by the disabled button (AC-025).
- On 201: reset values and errors, focus Title, show the notice, invalidate the contact's to-dos (AC-026).

**Complete / reopen.** Each `TodoItem` owns its own mutation (`useSetTodoDone`), so pending state is per item (AC-034). The checkbox is controlled by `todo.isDone` from the cache and `disabled` while that item's mutation is pending; it changes only when the cache is updated from the 200 response (AC-032, AC-033, no optimistic change). Failures are reported to the section through callbacks and shown in one section-level `ErrorAlert`, which is cleared when any item starts a new complete/reopen. **As built:** it is also cleared when any item's request succeeds (`onSuccess: () => onNotice(null)`), which can hide another item's failure when two toggles overlap; logged as a roadmap follow-up for spec 006. The alert lives in the section, not the item, because a 404 makes the item disappear (AC-035).
**Focus after settling (amended 2026-12-08, owner decision).** When an item's complete/reopen request settles (a 200, or an unexpected failure), focus returns to that item's checkbox once it's enabled again. This is done in an effect after the render that re-enables it, because focus can't go to a disabled control. The reason: the checkbox is disabled while pending (AC-034), and disabling the focused control drops focus to `body`, so a keyboard user would lose their place. The checkbox is focused only when focus was lost (still on `body`), so a user who has already moved on with Tab or the mouse is never pulled back (owner confirmed 2026-12-08).
**On a 404 (AC-035, owner decision 2026-12-08).** The item is about to disappear, so it does **not** refocus its checkbox. Focus goes to the section's `This to-do no longer exists.` alert instead. The alert can take focus (`tabIndex={-1}`: focusable by script, not a Tab stop) and is focused in an effect after the render that shows it. The same "only if focus is still on `body`" condition applies. Focus stays on the alert while the refetch removes the item, because the alert is section-level and isn't unmounted by the list change. To support this, `ErrorAlert` gains two optional props, `tabIndex?: number` and `ref?: Ref<HTMLDivElement>` (React 19 ref-as-prop). Every other alert is unchanged and still not focusable. The AC-036 failure alert isn't focused; focus returns to the checkbox as described above.

**Delete dialog** (ADR-0011). `DeleteContactDialog` renders `ModalDialog`:
- Portalled to `document.body`, `role="dialog"`, `aria-modal="true"`, `aria-labelledby` its heading `Delete "{display name}"?`, `aria-describedby` the warning text.
- On open: remembers `document.activeElement`, sets `inert` on every other child of `document.body` (restoring each one's previous `inert` on close), and focuses `Cancel`. On close: removes `inert` and returns focus to the remembered element (the `Delete contact` button) (AC-055, AC-056, NFR-007).
- A `keydown` listener on `document` while open: Escape calls `onDismiss` unless `dismissible` is false (busy, AC-057); Tab and Shift+Tab wrap between the first and last enabled focusable element inside the dialog with `preventDefault()` (NFR-007). Listening on `document` means Escape and Tab still work after the focused button becomes disabled.
- Buttons in DOM order `Cancel`, `Delete`. While the DELETE is pending both are `disabled`, `Delete` reads `Deleting…`, and Escape is ignored (AC-057). On an unexpected failure an `ErrorAlert` shows inside the dialog and the buttons re-enable (AC-060).

### Mapping a failed add or update
- `toContactFormErrors(error, 'update')`: as for create, plus a 404 (`isNotFound`) → `{ fields: {}, form: [], contactGone: true }` (AC-044). Create mode is unchanged (a 404 on create stays "couldn't be saved").
- `toTodoFormErrors(error)`: `validation` → `title` and `dueDate` messages (joined with a space) under their fields; a `contactId` key → `contactGone: true` and its message is dropped (AC-028); every other key's messages → `form` verbatim (AC-027). Anything else → `form: [ADD_TODO_FAILED_MESSAGE]` (AC-029).

## Components touched
All paths are under `web/`. No API or backend change. No new dependency.

| Component / module | Change | Notes |
|---|---|---|
| `src/api/client.ts` | modified | `apiPut`, `apiDelete`, 204 → `undefined`, `isNotFound` |
| `src/api/types.ts` | modified | `UpdateContactRequest`, `Todo`, `CreateTodoRequest` |
| `src/lib/queryClient.ts` | new | `shouldRetryQuery`, `createQueryClient` (AC-061) |
| `src/main.tsx` | modified | `createQueryClient()` instead of `new QueryClient()` |
| `src/lib/notice.ts` | new | Pure: `noticeState`, `readNotice` |
| `src/lib/useNoticeHere.ts` | new | Hook: show a notice without leaving the page (replace navigation to the current address) |
| `src/lib/validationMessages.ts` | modified | + `INVALID_DATE` |
| `src/components/AppLayout.tsx` (+ `.module.css`) | modified | Notifications region between header and `<main>` |
| `src/components/ErrorAlert.tsx` (+ `.module.css`) | new | The one `role="alert"` style (NFR-006); spec 004's list alert and form alert migrate to it |
| `src/components/ModalDialog.tsx` (+ `.module.css`) | new | ADR-0011 |
| `src/App.tsx` | modified | + `contacts/:id`, `contacts/:id/edit` |
| `src/features/contacts/useContacts.ts` | modified | Key shape, `useContact`, `useUpdateContact`, `useDeleteContact` |
| `src/features/contacts/ContactsPage.tsx` (+ `.module.css`) | modified | Own `createdContactName` status removed (moves to the shell); alert → `ErrorAlert` |
| `src/features/contacts/ContactsTable.tsx` | modified | Name cell is a `Link` to `/contacts/{id}` (AC-001) |
| `src/features/contacts/NewContactPage.tsx` | modified | Success: navigate (replace) to `/contacts/{id}` with the created notice (AC-052) |
| `src/features/contacts/ContactForm.tsx` (+ `.module.css`) | modified | `initialValues`, `type="email"`, Cancel disabled while saving, `contactGone` alert, `ErrorAlert` |
| `src/features/contacts/contactFormRules.ts` | modified | + `toContactFormValues`, `toUpdateContactRequest` |
| `src/features/contacts/contactFormErrors.ts` | modified | `mode` parameter, `contactGone`, `CONTACT_GONE_ON_SAVE_MESSAGE` |
| `src/features/contacts/contactNotices.ts` | new | `createdNotice`, `updatedNotice`, `deletedNotice` |
| `src/features/contacts/ContactDetailPage.tsx` (+ `.module.css`) | new | Detail page, rendering rules above |
| `src/features/contacts/ContactDetails.tsx` | new | The six labelled fields (`<dl>`) |
| `src/features/contacts/ContactNotFound.tsx` | new | Heading + `Go to contacts` link (AC-008, AC-018, AC-038) |
| `src/features/contacts/EditContactPage.tsx` | new | Edit page |
| `src/features/contacts/DeleteContactDialog.tsx` | new | The delete dialog |
| `src/features/todos/useTodos.ts` | new | `todoKeys`, `useContactTodos`, `useCreateTodo`, `useSetTodoDone` |
| `src/features/todos/ContactTodosSection.tsx` (+ `.module.css`) | new | Section, list, count, states, section alert |
| `src/features/todos/TodoItem.tsx` | new | Checkbox + title + due text; done style |
| `src/features/todos/AddTodoForm.tsx` (+ `.module.css`) | new | Add form |
| `src/features/todos/todoFormRules.ts` | new | Pure rules + request mapping |
| `src/features/todos/todoFormErrors.ts` | new | Pure error mapping |
| `src/features/todos/todoText.ts` | new | Pure: `todoCountText`, `dueText`, `todoAddedNotice` |
| `src/test/*` | modified/new (test-writer) | See Test strategy |
| `docs/adr/0011-accessible-modal-dialog-without-a-dependency.md` | new (planner) | Proposed |

## Interfaces & data
These signatures are what the tests target. The implementer may add private helpers. Public names should stay as written unless the test-writer and implementer agree on a change in the task's review. TypeScript constraints are as in spec 004 (strict, `erasableSyntaxOnly`, `verbatimModuleSyntax`: no `enum`, no parameter properties, `import type`).

### API client (`src/api/client.ts`), additions
```ts
export function apiPut<TResponse>(path: string, body: unknown, options?: { signal?: AbortSignal }): Promise<TResponse>
export function apiDelete(path: string, options?: { signal?: AbortSignal }): Promise<void>
export function isNotFound(error: unknown): error is ApiError   // ApiError && status === 404
```
- `apiPut` sends `Content-Type: application/json` and `JSON.stringify(body)`, like `apiPost`. `apiDelete` sends no body and no `Content-Type`. All send `Accept: application/json`.
- **204** (any method): resolves with `undefined` without reading the body. Any other 2xx keeps today's rule (unreadable JSON → `unexpected`).
- Error classification is unchanged. A 404 is `kind: 'unexpected'`, `status: 404`; `isNotFound` is how pages and mappers recognize it.

### DTOs (`src/api/types.ts`), additions (mirror `TodoResponse`, `CreateTodoRequest`, `UpdateContactRequest` in `src/MicroCrm.Api/`)
```ts
export type UpdateContactRequest = CreateContactRequest   // full replace, same six fields
export type Todo = {
  id: string; title: string; notes: string | null; contactId: string | null
  dueDate: string | null        // 'YYYY-MM-DD', never converted to Date (ADR-0007)
  isDone: boolean; completedAt: string | null; createdAt: string; updatedAt: string
}
export type CreateTodoRequest = { title: string; notes: null; dueDate: string | null; contactId: string }
```

### HTTP calls added by this spec (API unchanged; specs 002/003)
```text
GET    /api/contacts/{id}                       200 Contact | 404 (also non-GUID id)
PUT    /api/contacts/{id}   UpdateContactRequest 200 Contact | 400 validation | 404 | 409 | 5xx
DELETE /api/contacts/{id}                       204 (empty body) | 404 | 5xx
GET    /api/contacts/{id}/todos?page=1&pageSize=100     (no status)  200 PagedResponse<Todo> | 404
POST   /api/todos           CreateTodoRequest   201 Todo | 400 validation (title, dueDate, contactId, ...) | 5xx
POST   /api/todos/{todoId}/complete              200 Todo | 404
POST   /api/todos/{todoId}/reopen                200 Todo | 404
```
`{id}` from the address is always passed through `encodeURIComponent`. A non-GUID id reaches the API, which answers 404 (route constraint).

### Retry policy (`src/lib/queryClient.ts`)
```ts
export const MAX_QUERY_RETRIES = 1
export function shouldRetryQuery(failureCount: number, error: unknown): boolean
// false when error is an ApiError with 400 <= status <= 499; otherwise failureCount < MAX_QUERY_RETRIES
export function createQueryClient(): QueryClient
// new QueryClient({ defaultOptions: { queries: { retry: shouldRetryQuery } } }); mutations left at TanStack's default (no retry)
```
TanStack calls `retry(failureCount, error)` with `failureCount` 0 before the first retry. `retryDelay` stays TanStack's default (1 s before the first retry).

### Notices (`src/lib/notice.ts`, `src/lib/useNoticeHere.ts`, `features/contacts/contactNotices.ts`, `features/todos/todoText.ts`)
```ts
export type NoticeState = { notice: string }
export function noticeState(text: string): NoticeState
export function readNotice(state: unknown): string | null   // a non-empty string `notice` property, else null
export function useNoticeHere(): (text: string) => void
// navigate({ pathname, search } of the current location, { replace: true, state: noticeState(text) })

export function createdNotice(displayName: string): string   // `Contact "${name}" created.`
export function updatedNotice(displayName: string): string   // `Contact "${name}" updated.`
export function deletedNotice(displayName: string): string   // `Contact "${name}" deleted.`
export function todoAddedNotice(title: string): string       // `To-do "${title}" added.`
```

### Contacts hooks (`src/features/contacts/useContacts.ts`), additions
```ts
export const contactKeys = {
  all: ['contacts'] as const,
  lists: () => ['contacts', 'list'] as const,
  list: (params: ContactListParams) => ['contacts', 'list', params] as const,
  detail: (id: string) => ['contacts', 'detail', id] as const,
}
export function useContact(id: string): UseQueryResult<Contact, Error>
export function useUpdateContact(id: string): UseMutationResult<Contact, Error, UpdateContactRequest>
export function useDeleteContact(id: string): UseMutationResult<void, Error, void>
// mutationFn: apiDelete; a 404 (isNotFound) resolves as success (AC-059), stated in a comment, not swallowed silently
```
Cache actions after update and delete happen in one synchronous callback (see "Query keys and cache rules"). **As built:** the signatures are `useDeleteContact(id: string, onDeleted: () => void)`, with the navigate in `onDeleted` and the removals in the hook's `onSuccess`; and for update the cache writes are in the hook's `onSuccess` while the page's per-call `onSuccess` only navigates. Both pages also share `contactLoadState(contact, alsoNotFound?)` (`features/contacts/ContactLoadState.tsx`), which renders the not found, loading and load-error states; the detail page uses it error first, the edit page uses it only while `contact.data` is absent (data first).

### To-dos hooks (`src/features/todos/useTodos.ts`)
```ts
export const CONTACT_TODOS_PAGE_SIZE = 100
export const todoKeys = {
  all: ['todos'] as const,
  byContact: (contactId: string) => ['todos', 'contact', contactId] as const,
}
export function useContactTodos(contactId: string, options: { enabled: boolean }): UseQueryResult<PagedResponse<Todo>, Error>
// GET /api/contacts/{id}/todos?page=1&pageSize=100, TanStack's signal passed
export function useCreateTodo(contactId: string): UseMutationResult<Todo, Error, CreateTodoRequest>
// onSuccess: invalidateQueries(todoKeys.byContact(contactId))
export function useSetTodoDone(contactId: string, todoId: string): UseMutationResult<Todo, Error, boolean>
// one per TodoItem (amended 2026-12-08, as built in T-13); the variable is `done`
// done ? POST /api/todos/{todoId}/complete : /reopen, sent with no body
// onSuccess: setQueryData(todoKeys.byContact(contactId), replace the item with the response);
//   then, only if isFetching({ queryKey }) for that key, void invalidateQueries({ queryKey }) (not awaited; see cache rules)
// onError: a 404 (isNotFound) → invalidateQueries(todoKeys.byContact(contactId))
```
Note on the complete/reopen body (amended 2026-12-08, recorded as agreed): the POSTs send **no body**. `apiPost(path, undefined)` leaves `init.body` undefined, because `JSON.stringify(undefined)` is `undefined`. `Content-Type: application/json` is still sent by the shared POST path, and the API's complete/reopen handlers, which take no body, ignore it. This replaces the earlier note about sending `null`.

### Form rules and mapping
```ts
// features/contacts/contactFormRules.ts (additions)
export function toContactFormValues(contact: Contact): ContactFormValues            // null → ''
export function toUpdateContactRequest(values: ContactFormValues): UpdateContactRequest  // same mapping as create

// features/contacts/contactFormErrors.ts (changes)
export type ContactFormServerErrors = { fields: ContactFieldErrors; form: string[]; contactGone?: true }
export const CONTACT_GONE_ON_SAVE_MESSAGE = "This contact no longer exists, so your changes can't be saved."
export function toContactFormErrors(error: unknown, mode?: 'create' | 'update'): ContactFormServerErrors  // default 'create'

// features/todos/todoFormRules.ts
export type TodoFormField = 'title' | 'dueDate'
export const TODO_FORM_FIELDS: readonly TodoFormField[]        // ['title', 'dueDate'] (form order)
export const TODO_TITLE_MAX = 200
export type TodoFormValues = { title: string; dueDate: string }
export type TodoFieldErrors = Partial<Record<TodoFormField, string>>
export function isValidDateOnly(value: string): boolean
// exactly /^\d{4}-\d{2}-\d{2}$/, year 0001-9999, month 01-12, day within the month (leap years: /4, not /100 unless /400). No Date object.
export function validateTodoField(field: TodoFormField, value: string, dueDateBadInput?: boolean): string | undefined
export function validateTodoForm(values: TodoFormValues, dueDateBadInput: boolean): TodoFieldErrors
// title: trimmed blank → REQUIRED; > 200 → maxLengthMessage(200)
// dueDate: badInput → INVALID_DATE; trimmed blank → ok; !isValidDateOnly(trimmed) → INVALID_DATE
export function toCreateTodoRequest(values: TodoFormValues, contactId: string): CreateTodoRequest
// { title: trimmed, notes: null, dueDate: trimmed || null, contactId }

// features/todos/todoFormErrors.ts
export type TodoFormServerErrors = { fields: TodoFieldErrors; form: string[]; contactGone?: true }
export const ADD_TODO_FAILED_MESSAGE = "The to-do couldn't be added. Try again."
export const CONTACT_GONE_MESSAGE = 'This contact no longer exists.'
export function toTodoFormErrors(error: unknown): TodoFormServerErrors

// features/todos/todoText.ts
export function todoCountText(shown: number, totalCount: number): string
// totalCount > shown → `Showing ${shown} of ${totalCount} to-dos.`; 1 → '1 to-do'; else `${n} to-dos`
export function dueText(dueDate: string | null): string | null   // `Due ${dueDate}` or null; the string as returned

// lib/validationMessages.ts (addition)
export const INVALID_DATE = 'Must be a valid date in YYYY-MM-DD format.'
```

> As built (T-22, 2026-12-09): `INVALID_DATE` is `Must be a valid date.` (AC-023 amended; the native picker shows the locale format). The API message is unchanged and server 400 messages are shown verbatim. The page-level AC-023 message is now covered by a test in `ContactTodosSection.add.test.tsx` that stubs `validity.badInput`.

### Components (props)
```ts
// components/ErrorAlert.tsx
type ErrorAlertProps = { children: ReactNode; tabIndex?: number; ref?: Ref<HTMLDivElement> }   // <div role="alert" className={styles.alert}>; tabIndex/ref added 2026-12-08 for the AC-035 focus move only

// components/ModalDialog.tsx (ADR-0011)
type ModalDialogProps = {
  title: string                      // heading text and the dialog's accessible name
  description: ReactNode             // linked with aria-describedby
  dismissible: boolean               // false while busy: Escape does nothing
  onDismiss: () => void              // Escape
  initialFocusRef: RefObject<HTMLElement | null>
  children: ReactNode                // buttons, alert
}

// features/contacts/ContactForm.tsx (changes)
type ContactFormProps = {
  isSaving: boolean
  serverErrors: ContactFormServerErrors | null
  onSubmit: (values: ContactFormValues) => void
  cancelTo: string
  initialValues?: ContactFormValues   // read once on mount
}

// features/todos/ContactTodosSection.tsx
type ContactTodosSectionProps = { contactId: string; todos: UseQueryResult<PagedResponse<Todo>, Error> }
// features/todos/TodoItem.tsx
type TodoItemProps = { todo: Todo; contactId: string; onStart: () => void; onGone: () => void; onFailed: (title: string) => void }
// As built: type TodoItemProps = { todo: Todo; contactId: string; outcome: SetTodoDoneOutcome }
//   SetTodoDoneOutcome = { onStart(): void; onSuccess(): void; onFailure(gone: boolean): void }  (exported from useTodos.ts)
//   and useSetTodoDone(contactId, todoId, outcome)
// features/todos/AddTodoForm.tsx
type AddTodoFormProps = { contactId: string }
// features/contacts/DeleteContactDialog.tsx
type DeleteContactDialogProps = { contact: Contact; onClose: () => void }
```

### Routes (`src/App.tsx`)
```text
<Route element={<AppLayout />}>
  index                 -> <Navigate to="/contacts" replace />
  contacts              -> <ContactsPage />
  contacts/new          -> <NewContactPage />        (static segment outranks :id)
  contacts/:id          -> <ContactDetailPage />
  contacts/:id/edit     -> <EditContactPage />
  *                     -> <NotFoundPage />          (e.g. /contacts/123/whatever, spec 004 AC-003)
```
Navigations ending an action (all carry `state: noticeState(...)`):
- create 201 → `navigate('/contacts/' + created.id, { replace: true })` (AC-052)
- update 200 → `navigate('/contacts/' + id, { replace: true })` (AC-047)
- delete 204/404 → `navigate('/contacts', { replace: true })` (AC-058, AC-059)
- to-do 201 → `useNoticeHere()` (replace to the current address) (AC-026)

### Exact UI text and roles (tests query these; NFR-002)
| Where | Element | Text / accessible name |
|---|---|---|
| Shell (every page) | `status` named `Notifications` (`aria-label`), between `banner` and `main` | empty, or one `<p>` with the notice |
| List | table `Contacts`, Name cell | `link` named by the display name → `/contacts/{id}` |
| Detail | `status` | `Loading contact…` (U+2026) |
| | `heading` level 1 | display name |
| | `<dl>`: `term`/`definition` pairs | `First name`, `Last name`, `Email`, `Phone`, `Company`, `Notes`; value or `Not set`. Notes keep line breaks (`white-space: pre-line`) |
| | link | `Edit` → `/contacts/{id}/edit` |
| | button | `Delete contact` |
| Not found (detail, edit) | `heading` level 1 | `Contact not found` |
| | link | `Go to contacts` → `/contacts` |
| Load error (detail, edit) | `alert` | `Couldn't load this contact.` + button `Try again` |
| To-dos | `heading` level 2 | `To-dos` |
| | `status` | `Loading to-dos…` |
| | `alert` | `Couldn't load to-dos.` + button `Try again` |
| | text | `No to-dos for this contact yet.` |
| | text | `3 to-dos` / `1 to-do` / `Showing 100 of 150 to-dos.` |
| | `list` named `To-dos` (`aria-label`), one `listitem` per to-do | `checkbox` named by the title (`<label>` wraps it); text `Due YYYY-MM-DD` when set; done items get a visual style (line-through, muted) |
| | `alert` (section) | `This to-do no longer exists.` / `Couldn't update "{title}". Try again.` |
| Add form | `form` named `Add a to-do` (`aria-label`) | textbox `Title` (`aria-required="true"`, `*` marker `aria-hidden`); date input labelled `Due date` (`type="date"`; query with `getByLabelText`); button `Add to-do`, while pending `Adding…` and `disabled` |
| | field error | id `todo-{field}-error`, `aria-describedby`, `aria-invalid="true"` |
| | `alert` | unknown-key messages verbatim / `This contact no longer exists.` + link `Go to contacts` / `The to-do couldn't be added. Try again.` |
| Edit | `heading` level 1 | `Edit contact` |
| | form | as spec 004 create form; Email `type="email"` (role `textbox`); button `Save` / `Saving…`; link `Cancel` → `/contacts/{id}` (`aria-disabled="true"` while saving) |
| | `alert` | unknown-key messages / `This contact no longer exists, so your changes can't be saved.` + link `Go to contacts` / `The contact couldn't be saved. Try again.` |
| Create | link | `Cancel` → `/contacts` (`aria-disabled="true"` while saving); Email `type="email"` |
| Dialog | `dialog` (`aria-modal="true"`) | name `Delete "{display name}"?`; description `Their to-dos will be kept but will no longer be linked to a contact.`; buttons `Cancel`, `Delete` (`Deleting…` while pending; both `disabled`) |
| | `alert` (inside the dialog) | `The contact couldn't be deleted. Try again.` |
| Notices | inside `Notifications` | `Contact "{name}" created.` / `Contact "{name}" updated.` / `Contact "{name}" deleted.` / `To-do "{title}" added.` |

## Test strategy
All web tests use Vitest, Testing Library, user-event, and MSW (`FRONTEND_TEST_CMD`). Page tests render `<App />` through `renderWithProviders` at a route (NFR-001). HTTP is mocked only with MSW; ProblemDetails bodies come from `test/msw/problems.ts`. Queries go by role, label, or text (NFR-002). Test names end with the AC ID.

**Test utility changes** (test-writer owns `web/src/test/*`):
- `test/renderWithProviders.tsx`: new option `routeState?: unknown`, used as the initial entry's history state (`initialEntries={[{ pathname, search, state }]}`), so notice tests don't need a navigating helper component. Extend `renderWithProviders.test.tsx`.
- `test/msw/fixtures.ts`: `aTodo(overrides?)` (unique id, `dueDate: null`, `isDone: false`, `contactId: null`, `notes: null`) and `todosPage(items, { page = 1, pageSize = 100, totalCount = items.length })`.
- `test/msw/handlers.ts`: a default `GET /api/contacts/:id/todos` returning an empty page that echoes `page`/`pageSize`, so every detail-page test that doesn't care about to-dos still has a handler. **No** default for `GET /api/contacts/:id`; tests register the contact they expect.
- `test/msw/contactHandlers.ts` (new, optional helper): `serveContact(contact, { todos?: Todo[] })` registers `GET /api/contacts/{contact.id}` and, when given, its to-dos.

**Techniques:**
- Held responses with `deferred()` for every loading/saving/adding/deleting state.
- "SHALL NOT send" with `recordRequests()`; `onUnhandledRequest: 'error'` stays on.
- **Scoping the Notifications region.** The region is a `status` outside `<main>`. A loading indicator is found with `within(screen.getByRole('main')).findByRole('status')`, or by its text; a notice is found with `within(screen.getByRole('status', { name: 'Notifications' })).findByText(...)`.
- **Time zones (AC-019).** In `ContactTodosSection.test.tsx`, an `it.each` over `Pacific/Pago_Pago` (UTC−11) and `Pacific/Kiritimati` (UTC+14) sets `process.env.TZ` before rendering and restores it with `onTestFinished`; Node applies a runtime `TZ` change. The test asserts `Due 2026-03-01` for a to-do whose `dueDate` is `'2026-03-01'`, and `Due 2026-12-31` for `'2026-12-31'`. It is a regression guard: it passes as soon as the string is shown unconverted, and fails if anyone routes the value through `Date`.
- **Retry policy (AC-061).** `lib/queryClient.test.tsx`: unit table for `shouldRetryQuery`, a check that `createQueryClient().getDefaultOptions()` uses it for queries and sets nothing for mutations, and component tests with `renderWithProviders(<App />, { route: '/contacts', queryClient: createQueryClient() })`: a 404 and a 400 → exactly one list GET and the error state; a 500 then 200 → two GETs and the table; two 500s → exactly two GETs and the error alert. Use `findBy…(…, { timeout: 3000 })` because the first retry waits 1 s.
- **Dialog (NFR-007).** jsdom 29 has no `HTMLDialogElement.showModal` and doesn't implement `inert`, which is why ADR-0011 uses a hand-rolled dialog. Tests check: focus starts on `Cancel`; `user.tab()` and `user.tab({ shift: true })` stay inside the dialog and wrap; every element outside the dialog (the `Delete contact` button, the `Edit` link, the `Contacts` nav link) has an `[inert]` ancestor while it's open and none after it closes. Real-browser modality (mouse and screen reader) is the owner's NFR-008 check.
- **Due date incomplete entry (AC-023, Q5).** jsdom sanitizes a `type="date"` value to `''` and never sets `badInput`, so the page test covers only what jsdom can express (a non-blank valid date is sent, a blank one is `null`); the rule's `badInput` branch and the invalid-string cases are unit-tested in `todoFormRules.test.ts`, and the owner checks a partial entry in a real browser (NFR-008).

### Spec 004 test changes (owned by the test-writer; spec changes confirmed by the owner, not weakenings)
Each is listed again in the task that makes it, by test name, so the reviewer can check nothing else changed.

1. **Q7, narrowed "no status" assertions (T-03).** `expect(screen.queryByRole('status')).not.toBeInTheDocument()` becomes `expect(within(screen.getByRole('main')).queryByRole('status')).not.toBeInTheDocument()` (the only `status` inside `main` on the list page is `Loading contacts…`), in:
   - `ContactsPage.test.tsx` line 160, in the AC-008 loading test;
   - `ContactsPage.test.tsx` line 173, `shows an alert with Try again, and no table or empty message, after a 500 [AC-009]`;
   - `ContactsPage.search.test.tsx` lines 396 and 453, in the AC-049 address-term tests.
2. **Q7 consequence, `findByRole('status')` loading queries (T-03).** With two `status` elements, `findByRole('status')` throws "multiple elements". The same assertion is scoped to `main`: `within(screen.getByRole('main')).findByRole('status')` then `toHaveTextContent('Loading contacts…')`, in `ContactsPage.test.tsx` lines 148, 211, 253 and `ContactsPage.search.test.tsx` line 183. Nothing else in those tests changes. (Not enumerated in the spec; see Open questions in the report. It keeps the original strength.)
3. **Notice state moves to the shell (T-03).** In `NewContactPage.test.tsx`, `shows the confirmation for well-formed state (proves the harness) [AC-045]` and the `shows no confirmation and still renders the list for %s as state [AC-045]` table are rewritten as AC-004 tests in `components/AppLayout.test.tsx` against `{ notice: … }` state (well-formed shows it in the region; a string, number, `null`, `{}`, an array, a non-string/`null`/object/empty-string `notice` all leave the region empty and the page rendered). The `GoToListWithState` helper is replaced by the `routeState` option.
4. **AC-052/AC-053 replace spec 004 AC-045/AC-046 (T-07).** In `NewContactPage.test.tsx`: `returns to /contacts with no search or page and confirms the new contact by full name`, `names a first-name-only contact by first name alone`, `shows no confirmation on the list before any create`, `stays on the create page and shows no confirmation while the POST is held`, and `shows the loading state, not a stale table, while the second GET is held, then the new row` are rewritten against AC-052/AC-053 (see T-07). (The well-formed-state test and the state table were already moved in T-03.)
5. **AC-052 consequence (T-07).** `leaves no alert behind and shows the confirmation when the second attempt succeeds after a 500 [AC-044]` expects `pathname` `/contacts`; it becomes `/contacts/00000000-0000-7000-8000-00000000ffff` (the created id), and the test registers that contact's GET. Its AC-044 assertions (no alert, two POSTs, the notice) are unchanged. (Not enumerated in the spec; see Open questions.)
6. **Q8, email trimming (T-15).** Checked every spec 004 page test that types an email. Only `sends one POST with the trimmed values of all six fields [AC-038]` pads one (`' ada@example.com '`). With `type="email"`, jsdom strips the padding before the app sees it, so the page test no longer proves Email trimming. The test keeps its other five padded fields and its expected body; the test-writer adds a comment that Email trimming is proven by `toCreateContactRequest` `trims every field [AC-038]` (unit, already pads Email) and by the new `toUpdateContactRequest` row (T-17). If the padded email makes the page test fail under jsdom, its Email value becomes `'ada@example.com'` under the same decision. No other page test pads an email (`'ada@'`, `'x@'`, `'x'.repeat(300)`, `a@xxx…` and the plain valid addresses are unaffected by sanitization).
7. **Nit 28 (T-17).** `contactFormRules.test.ts` gains a row for each mapping: `toCreateContactRequest` and `toUpdateContactRequest` with a blank (and a whitespace-only) first name give `firstName: ''`, never `null`.

| AC / NFR | Level | Test file | Notes |
|---|---|---|---|
| (client) | unit (MSW) | `web/src/api/client.test.ts` | PUT/DELETE method and body, 204 empty body, `isNotFound` |
| AC-061 | unit + component | `web/src/lib/queryClient.test.tsx` | See Techniques |
| AC-004, AC-005 | unit + component | `web/src/lib/notice.test.ts`, `web/src/components/AppLayout.test.tsx`, `web/src/App.test.tsx` | Region on every route at first render; `routeState`; navigating clears |
| AC-001 | component | `web/src/features/contacts/ContactsPage.test.tsx` | Link name and href |
| AC-002, AC-003, AC-006–AC-011 | component | `web/src/features/contacts/ContactDetailPage.test.tsx` | Direct open; Back with `goBack()`; `deferred`; 404 and non-GUID; 500 then success |
| AC-052, AC-053 | component | `web/src/features/contacts/NewContactPage.test.tsx` | Rewritten spec 004 tests |
| AC-012–AC-019 | component + unit | `web/src/features/todos/ContactTodosSection.test.tsx`, `web/src/features/todos/todoText.test.ts` | Request query via `recordRequests`; TZ `it.each` |
| AC-020–AC-031 | component + unit | `web/src/features/todos/ContactTodosSection.add.test.tsx`, `web/src/features/todos/todoFormRules.test.ts`, `web/src/features/todos/todoFormErrors.test.ts` | Body via `recordRequests`; held POST; 400 with `title`/`dueDate`/`notes`/`contactId` |
| AC-032–AC-036 | component | `web/src/features/todos/ContactTodosSection.toggle.test.tsx` | Two items; held complete for one |
| AC-051 (create), AC-054 | component | `web/src/features/contacts/NewContactPage.validation.test.tsx` | Held POST, click Cancel, path unchanged |
| AC-037–AC-039, AC-049, AC-050, AC-054 (edit) | component + unit | `web/src/features/contacts/EditContactPage.test.tsx`, `web/src/features/contacts/contactFormRules.test.ts` | `queryClient.invalidateQueries` with a changed GET for AC-049 |
| AC-040–AC-048, AC-051 (edit) | component + unit | `web/src/features/contacts/EditContactPage.save.test.tsx`, `web/src/features/contacts/contactFormRules.test.ts`, `web/src/features/contacts/contactFormErrors.test.ts` | Stateful GET handler for AC-047; held second GET to prove the saved values come from the response |
| AC-055–AC-060, NFR-007 | component | `web/src/features/contacts/ContactDetailPage.delete.test.tsx` | Focus, Tab wrap, `[inert]`, Escape, held DELETE, 404, 500 |
| NFR-001, NFR-002 | review | all of the above | |
| NFR-003, NFR-005 | review + unit | `client.test.ts` | Grep for `fetch(` and `console.` |
| NFR-004 | commands | every task's evidence | |
| NFR-006 | review + manual | FINAL | Every `role="alert"` in `web/src` (outside tests) is rendered by `ErrorAlert`; owner's visual check |
| NFR-008 | manual | FINAL | Steps in `tasks.md` |

## Dependencies
None. The dialog is hand-rolled (ADR-0011); the notice region, retry policy, and date rule need no package. React 19 supports the `inert` attribute as a boolean prop and `createPortal` is in `react-dom`, both already installed.

## Risks & mitigations
- **Stray GET after delete.** Removing the contact's queries while the detail page is still mounted could make it refetch the deleted contact. Mitigation: navigate first, then remove, in one synchronous callback; the AC-058 test asserts exactly one `GET /api/contacts/{id}`. **As built:** that test shows no stray GET happens, but it can't prove the order, because `removeQueries` doesn't notify observers. The order "navigate, then remove" is checked by inspection of `useDeleteContact`.
- **Background refetch resets the edit form.** Mitigation: the form reads `initialValues` once and the edit page keeps the form mounted once data exists (rendering rule 1); AC-049 test invalidates the query with a different server value.
- **Identical repeated notices not re-announced.** Mitigation: the notice `<p>` is keyed by `location.key`, so each notice is a new node. Screen-reader behavior is checked by the owner (NFR-008).
- **Notice persists in history state.** Reload or Back to that entry shows it again. Accepted (spec non-goal).
- **jsdom and `type="email"` / `type="date"`.** Value sanitization hides padding and partial dates from page tests. Mitigation: trimming and date rules are unit-tested (Q5, Q8), plus NFR-008. user-event 14 types into email and date inputs; if a specific interaction fails in jsdom, the test-writer uses `user.clear` + `user.type`/`user.paste` with a full value.
- **Focus lost when a dialog button is disabled.** Clicking `Delete` disables the focused button and the browser moves focus to `body`. The `document`-level key listener keeps Escape and Tab handling working; the background is `inert`, so Tab can only land in the dialog. The owner checks this with a keyboard (NFR-008).
- **Section-level toggle alert vs. two concurrent failures.** Only the latest failure shows. Acceptable: the spec has no criterion for concurrent failures.
- **Retry test duration.** The app client waits 1 s before its one retry; two component tests take about 1 s each. Acceptable; timeouts are raised to 3 s for those queries only.
- **Spec 004 test edits.** Items 2 and 5 under "Spec 004 test changes" aren't enumerated in the spec. They're direct consequences of Q7 and U4 and keep every assertion's strength; raised for the owner at plan approval.

## Amendment 2026-12-07: a 404 is final for background refetches (T-21)
**Problem** (T-09 review, Should-fix 2). In TanStack v5, a query with no data that refetches goes back to `pending` with `error: null`. After a to-dos 404 has shown Contact not found (AC-018), a window-focus or reconnect refetch of the to-dos query makes `isNotFound(todos.error)` false. The contact query still holds data, so the page renders the deleted contact's heading, details, Edit, Delete and `Loading to-dos…` until the next 404 arrives. A contact 404 (AC-008) does the same: `Loading contact…` replaces Contact not found while the refetch is in flight. The settled state is correct; the transient state breaks AC-008/AC-018.

**Decision.** Don't refetch a query on focus or reconnect while its last error is a 404. Both `useContact` and `useContactTodos` set:
```ts
refetchOnWindowFocus: refetchUnlessNotFound,
refetchOnReconnect: refetchUnlessNotFound,
```
using one pure, exported predicate in `src/lib/queryClient.ts`, next to the retry policy:
```ts
export function refetchUnlessNotFound(query: { state: { error: unknown } }): boolean
// false when isNotFound(query.state.error); otherwise true (TanStack's default for both options)
```
A query that hasn't failed, or failed with anything other than a 404, keeps TanStack's default behavior. The options are set per hook, not in `createQueryClient()`, so the test providers (`retry: false`) exercise the same behavior as the app.

**Rejected: remove the contact's queries on a 404.** Removing a query that a mounted observer still uses makes it fetch again at once: a new request and the same `Loading…` flash. Doing it during render or in an effect is also fragile.

**Relation to the T-02 retry policy.** It's the same idea applied to another trigger. `shouldRetryQuery` already treats a 4xx as final for retries; this treats a 404 as final for focus and reconnect. `shouldRetryQuery`, `MAX_QUERY_RETRIES` and `createQueryClient()` don't change, and AC-061's tests are unaffected.

**Relation to the cache rules (T-11, T-14, T-20).** None of the rules in "Query keys and cache rules" change. Explicit invalidations (to-do added, complete/reopen 404) can't fire against a not-found page: the add form and the checkboxes aren't rendered there. Delete (T-20) navigates away first and then removes `contactKeys.all` and `todoKeys.all`, which also drops any cached 404 queries. A later visit to the same address mounts a fresh query, shows `Loading contact…` (AC-006) and asks the API again. `refetchOnMount` is unchanged, so remounting the page (for example from the "Go to contacts" link and Back) asks again too. That's a new visit, and a loading state is correct for it.

**Scope notes.**
- After a to-dos 404, the contact query (which has data and no error) may still refetch on focus. That's harmless, because page rule 1 stays true while `todos.error` is a 404.
- The edit page (T-16) uses `useContact`, so its Contact not found state (AC-038) gets the same protection without extra work.
- Only focus and reconnect are covered. An explicit `refetch()`/`invalidateQueries` of a 404 query still resets it to `pending`; no code path does that while Contact not found is shown.

**Testing.** A unit table for `refetchUnlessNotFound` in `lib/queryClient.test.tsx`. Page tests trigger focus with TanStack's public `focusManager.setFocused(true)` and reconnect with `onlineManager.setOnline(false)` then `setOnline(true)`. These are real library calls, not `vi.mock`, so NFR-001 holds. jsdom has no reliable visibility change, and v5 listens only to `visibilitychange`. Both managers are global singletons: each test restores them with `onTestFinished` (`focusManager.setFocused(undefined)`, `onlineManager.setOnline(true)`).

## Rollout
Web only. No API change, no migration, no flag, no new dependency. Rollback is reverting the spec's commits.

## Doc drift for /document (not build tasks)
- `docs/conventions.md` (Frontend): `isNotFound` alongside `ApiError` kinds; 204 handling; `apiPut`/`apiDelete`; notices via history state + the shell's Notifications region (`noticeState`, `useNoticeHere`); `ErrorAlert` for every alert; `ModalDialog` (ADR-0011); query key shape (`['contacts', 'list', …]`, `['contacts', 'detail', id]`, `['todos', 'contact', id]`); `createQueryClient` and the retry policy; `features/todos/` layout. Frontend tests: `routeState`, `aTodo`/`todosPage`, the default to-dos handler, scoping `status` queries to `main`, the TZ technique.
- `docs/architecture.md`: routes, detail/edit pages, `features/todos/`, `lib/queryClient.ts`, shell region, `ErrorAlert`/`ModalDialog`.
- `docs/roadmap.md`: row 005 Done; remove the "TanStack Query retry policy" follow-up (absorbed by AC-061); the spec 004 carry-overs are resolved.
- `specs/004-web-contacts-list-create/spec.md`: mark AC-045/AC-046 superseded by spec 005 AC-052/AC-053.
- ADR-0011 status → Accepted when the plan is approved.
- CHANGELOG entry.
