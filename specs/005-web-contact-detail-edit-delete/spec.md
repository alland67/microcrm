# 005: Web: contact detail, edit, delete, and that contact's to-dos

**Status:** Done (2026-12-09; owner's NFR-008 manual check passed, recorded in review.md)
**Type:** Feature
**Author:** Allan Downs with planner
**Created:** 2026-12-07  **Approved:** 2026-12-07
**Amended:** 2026-12-07: owner answered Q1 to Q9 (all as recommended); Q6 accepted, adding AC-061 (app-wide query retry policy). 2026-12-09: owner approved changing the client-side Due date message to `Must be a valid date.` (AC-023, NFR-008 step 2 finding: the picker shows mm/dd/yyyy, so the YYYY-MM-DD wording was misleading); task T-22.
**Related:** `docs/roadmap.md` (row 005 and its spec 004 carry-overs), `specs/004-web-contacts-list-create/spec.md` (shell, list, create form, client rules, messages; AC-045 and AC-046 are changed here) and its `review.md` (Nit 24, Nit 28, Finding 31, Finding 32), `specs/002-contacts-api-update-delete/spec.md` (full-replace update, check order, 404/409, last-write-wins, Unlink decision), `specs/003-todos-api/spec.md` (to-do fields, rules, messages, list order, complete/reopen, `GET /api/contacts/{id}/todos`), `docs/conventions.md` (Frontend, Frontend tests), ADR-0006 (message style), ADR-0007 (date-only `dueDate`), ADR-0008 (Unlink by foreign key), ADR-0010 (React Router, declarative mode). Followed by spec 006 (to-dos page with filters, full to-do edit and delete).

## Problem
After spec 004 the CRM owner can list, search, and add contacts in the browser, but a contact is a dead end: rows don't open anything, there is no way to correct or remove a contact, and the to-dos the API already stores for a contact (spec 003) can't be seen or added from the web. To prepare for a call the owner needs one page per contact that shows their details and open follow-ups, lets them jot down a new to-do, tick one off, fix a typo in the contact, or delete the contact without losing the to-dos written about them. Spec 004 also left a few loose ends that this spec, which reuses the contact form, is the natural place to settle: where to go after creating a contact, Cancel while saving, an email-type Email field, how one-off notices are announced, and one style for error alerts.

## Goals
- The owner can open a contact from the list and see all its details and its to-dos on one page.
- The owner can add a to-do already linked to that contact, and mark that contact's to-dos done or reopen them.
- The owner can edit a contact on its own page, with the same rules and error handling as creating one, and return to the contact with a confirmation.
- The owner can delete a contact after a clear, accessible confirmation that says the contact's to-dos are kept but unlinked.
- After creating a contact the owner lands on that contact's page.
- Every page state is explicit: loading, not found, failed (with retry), empty, or showing data.
- Confirmations are announced reliably to assistive technology, and error alerts look the same everywhere.

## Non-goals / Out of scope
- **Editing or deleting a to-do** (title, notes, due date, contact link), and moving a to-do to another contact (spec 006).
- Entering or showing a to-do's **notes**, `createdAt`, `updatedAt`, or `completedAt` (Q4).
- An **"overdue"** marker or any open / done / overdue filter on the contact page (spec 006 decides how the web shows "overdue"; Q3).
- Paging through more than the first 100 of one contact's to-dos on the contact page (Q2). The to-dos page in spec 006 covers large lists.
- Showing a contact's `createdAt` or `updatedAt`, or any timestamp formatting.
- Lost-update detection, ETags, or warning that someone else changed the contact while it was being edited. Updates are last-write-wins (spec 002, conventions "no concurrency in v1").
- Undo, restore, or soft delete of a contact. Bulk delete.
- Warning about unsaved changes when leaving the create or edit page.
- `mailto:`/`tel:` links, copy buttons, avatars, or other presentation extras.
- Clearing a confirmation notice when the page is reloaded or reached again with Back (accepted in spec 004; unchanged).
- Any API change. Every endpoint used here exists and keeps its spec 001 to 003 behavior (see Constraints, "API fit").
- Retrying mutations (create, update, delete, add, complete, reopen): they are never retried automatically, so a failed save is never sent twice behind the owner's back.
- Authentication, multi-user, end-to-end tests, OpenAPI-generated types, internationalization (as in spec 004).

## Users & scenarios
- *As the CRM owner, I want to click a contact in the list and see everything about them, so that I can prepare before I call.*
- *As the CRM owner, I want to see and add that contact's to-dos on the same page, so that follow-ups stay with the person.*
- *As the CRM owner, I want to tick a to-do off, and untick it if I was wrong, so that what's still open is accurate.*
- *As the CRM owner, I want to correct a contact's details and be told the change was saved, so that my data stays current.*
- *As the CRM owner, I want to delete a contact only after confirming, and know their to-dos aren't lost, so that I don't remove anything by accident.*
- *As a screen-reader user, I want confirmations announced and dialogs to manage focus, so that I can use the CRM without seeing the screen.*

## Definitions and defaults used by the criteria
User decisions of 2026-12-07 are marked (U1 to U4). Items marked with a question number (Q1 to Q9) are planner proposals the owner accepted on 2026-12-07 (see Resolved decisions).

- **Pages:** **detail page** `/contacts/{id}`; **edit page** `/contacts/{id}/edit` (U2); the list page `/contacts` and create page `/contacts/new` are as in spec 004. `{id}` is whatever is in the address; an id that isn't a GUID is handled as "not found" (the API answers 404 for it).
- **Display name:** as spec 004 (first and last name joined by one space; first name alone when there is no last name).
- **Detail fields:** First name, Last name, Email, Phone, Company, Notes, always in that order, each with a visible label. A `null` value shows as `Not set`. Values are shown as returned; Notes keep their line breaks.
- **Contact's to-dos request:** `GET /api/contacts/{id}/todos?page=1&pageSize=100` with no `status` (Q2). Items are shown in the order the API returns them (due date ascending, no due date last, then creation; spec 003 AC-044), open and done mixed in that one list (Q1).
- **To-do item:** shows the title, then `Due YYYY-MM-DD` with the `dueDate` string exactly as returned (never converted through a date/time type, ADR-0007), or nothing when `dueDate` is `null`. Each item has a checkbox whose accessible name is the to-do's title; it is checked exactly when `isDone` is `true`. Done items are also visually distinguished (for example struck through or dimmed).
- **To-do count:** `{n} to-dos` (`1 to-do` for one) from `totalCount`; when `totalCount` exceeds the number of items shown, `Showing {shown} of {totalCount} to-dos.` instead.
- **Add to-do form** (U1, Q4): fields Title (required) and Due date (optional), and an "Add to-do" button. Rules after trimming: title required, at most 200 characters; due date, when not blank, a real calendar date in exactly `YYYY-MM-DD` form (spec 003 AC-012; entered with the browser's native date picker, Q5). The request is `POST /api/todos` with `title` (trimmed), `notes` `null`, `dueDate` (`YYYY-MM-DD` string or `null`), and `contactId` (this contact's id).
- **Complete / reopen** (U1): ticking an open to-do's checkbox sends `POST /api/todos/{id}/complete`; unticking a done one sends `POST /api/todos/{id}/reopen`. The checkbox shows the new state only after the API confirms it (no optimistic change).
- **Edit form** (U2): the spec 004 contact form, with heading "Edit contact", prefilled from the contact (a `null` field is an empty input), the same six fields, client rules, messages, focus and error behavior as the create form (spec 004 Definitions and AC-029 to AC-037). Saving sends a full replace `PUT /api/contacts/{id}` with all six fields, trimmed, and blank optional fields as `null` (so clearing a field removes the value; spec 002 AC-003). It is sent even when nothing changed.
- **Messages** (shown under the field, ADR-0006 text, from the shared message source): `Required.`, `Must be {max} characters or fewer.`, `Must be a valid email address.`, `Must be a valid date.` (Due date, client rule; amended 2026-12-09, see AC-023). Server messages from a 400 `errors` dictionary are shown verbatim. Duplicate email: `A contact with this email already exists.` (spec 004 Q5).
- **Notices** (one-off confirmations after an action), exact texts:
  - after create: `Contact "{display name}" created.`
  - after edit: `Contact "{display name}" updated.` (the name as saved)
  - after delete: `Contact "{display name}" deleted.`
  - after adding a to-do: `To-do "{title}" added.` (the title as returned)
- **Notifications region:** a region in the app shell with role `status` and accessible name "Notifications", present (possibly empty) on every page from the first render, into which notices are placed so assistive technology announces them (roadmap carry-over; Q7).
- **Error alert:** a message with role `alert`. All error alerts share one visual style (Finding 32; NFR-006).
- **Unexpected failure:** as spec 004: a network failure, a 5xx, or any response the page can't interpret (including a 400 without an `errors` dictionary).
- **Delete dialog** (U3): a modal dialog (role `dialog`, not the browser's built-in confirm) with the accessible name `Delete "{display name}"?`, the text `Their to-dos will be kept but will no longer be linked to a contact.`, a "Delete" button and a "Cancel" button.

## Acceptance criteria
EARS format. Each must be independently testable. IDs are stable; never renumber. IDs restart at AC-001 for this spec. "The API" below means the mocked API in component tests.

### Navigation and notices
| ID | Criterion |
|---|---|
| AC-001 | WHEN the contacts list shows contacts THE SYSTEM SHALL show each contact's name in the Name column as a link whose accessible name is the display name and which leads to that contact's detail page `/contacts/{id}`. |
| AC-002 | WHEN the owner opens `/contacts/{id}` directly (not by clicking through) THE SYSTEM SHALL show the detail page for that id, requesting `GET /api/contacts/{id}`. |
| AC-003 | WHEN the owner opens the detail page from a list showing a search term and page and then uses the browser's Back action THE SYSTEM SHALL show the list with the same search term and page. |
| AC-004 | WHEN any page is shown THE SYSTEM SHALL contain the Notifications region (role `status`, name "Notifications") from the first render, empty unless a notice applies, and SHALL place every notice defined in Definitions inside that region. |
| AC-005 | WHEN the owner navigates from a page showing a notice to another page THE SYSTEM SHALL no longer show that notice. |

### Detail page: contact
| ID | Criterion |
|---|---|
| AC-006 | WHILE the contact request has not completed, THE SYSTEM SHALL show a loading indicator (role `status`, text `Loading contact…`) and SHALL NOT show contact details, the to-dos section, an edit link, or a delete button. |
| AC-007 | WHEN the API returns the contact THE SYSTEM SHALL show a level-1 heading with the display name and the six detail fields with their labels and values per Definitions, showing `Not set` for each `null` value. |
| AC-008 | WHEN the contact request responds 404 (including for an id that isn't a GUID) THE SYSTEM SHALL show a "Contact not found" heading and a link to the contacts list page, and SHALL NOT show the to-dos section, an edit link, a delete button, or an error alert. |
| AC-009 | WHEN the contact request ends in an unexpected failure THE SYSTEM SHALL show an error alert saying the contact couldn't be loaded and a "Try again" button, and SHALL NOT show contact details or the to-dos section. |
| AC-010 | WHEN the owner activates "Try again" after a failed contact request THE SYSTEM SHALL repeat the request and, if it succeeds, show the contact in place of the error. |
| AC-011 | WHEN the detail page shows a contact THE SYSTEM SHALL show an "Edit" link to `/contacts/{id}/edit` and a "Delete contact" button. |

### Detail page: the contact's to-dos
| ID | Criterion |
|---|---|
| AC-012 | WHEN the detail page shows a contact THE SYSTEM SHALL show a "To-dos" section (level-2 heading) and request `GET /api/contacts/{id}/todos` with `page=1` and `pageSize=100` and no `status`. |
| AC-013 | WHEN the API returns to-dos THE SYSTEM SHALL show one item per to-do in the order returned, each with its title, `Due {dueDate}` with the `dueDate` string exactly as returned (or no due text when `dueDate` is `null`), and a checkbox named by the title that is checked exactly when the to-do is done. |
| AC-014 | WHEN the API returns to-dos THE SYSTEM SHALL show the count per Definitions (`3 to-dos`, `1 to-do`), and WHEN `totalCount` is greater than the number of items returned THE SYSTEM SHALL show `Showing {shown} of {totalCount} to-dos.` instead. |
| AC-015 | WHILE the to-dos request has not completed, THE SYSTEM SHALL show a loading indicator (role `status`, text `Loading to-dos…`) in the To-dos section, while still showing the contact details. |
| AC-016 | WHEN the API returns no to-dos for the contact THE SYSTEM SHALL show `No to-dos for this contact yet.` and no list or count. |
| AC-017 | WHEN the to-dos request ends in an unexpected failure THE SYSTEM SHALL show an error alert in the To-dos section saying the to-dos couldn't be loaded and a "Try again" button that repeats the request, while still showing the contact details. |
| AC-018 | WHEN the to-dos request responds 404 (the contact was deleted after it was loaded) THE SYSTEM SHALL show the "Contact not found" state of AC-008. |
| AC-019 | WHEN a to-do's `dueDate` is shown THE SYSTEM SHALL show the same calendar date as the returned string in every time zone, including time zones west and east of UTC (no day shift). |

### Detail page: add a to-do
| ID | Criterion |
|---|---|
| AC-020 | WHEN the detail page shows a contact THE SYSTEM SHALL show an add form in the To-dos section with labelled fields Title (marked required) and Due date, and an "Add to-do" button, whether the to-dos request is loading, failed, empty, or has items. |
| AC-021 | WHEN the owner submits the add form with Title empty or whitespace-only THE SYSTEM SHALL show `Required.` under Title and SHALL NOT send a create request. |
| AC-022 | WHEN the owner submits the add form with a Title longer than 200 characters after trimming THE SYSTEM SHALL show `Must be 200 characters or fewer.` under Title and SHALL NOT send a create request; a Title of exactly 200 characters after trimming SHALL be accepted. |
| AC-023 | WHEN the owner submits the add form with a non-blank Due date that is not a real calendar date in `YYYY-MM-DD` form (including an incomplete entry) THE SYSTEM SHALL show `Must be a valid date.` under Due date and SHALL NOT send a create request. (Amended 2026-12-09: the native date picker shows the browser's locale format, for example mm/dd/yyyy, so the message names no format. A server 400 `dueDate` message is still shown verbatim.) |
| AC-024 | WHEN the owner submits a valid add form THE SYSTEM SHALL send one `POST /api/todos` with `title` trimmed, `notes` `null`, `dueDate` as the `YYYY-MM-DD` string or `null` when blank, and `contactId` equal to this contact's id. |
| AC-025 | WHILE an add request is in progress, THE SYSTEM SHALL disable the "Add to-do" button and show that adding is in progress (`Adding…`), so a second click or Enter does not send a second request. |
| AC-026 | WHEN the API responds 201 to an add request THE SYSTEM SHALL empty the add form with no errors, move focus to Title, show `To-do "{title}" added.` in the Notifications region, and request the contact's to-dos again so the new to-do appears in the list. |
| AC-027 | WHEN the API responds 400 with an `errors` dictionary to an add request THE SYSTEM SHALL show the `title` and `dueDate` messages verbatim under their fields, show any other key's message (except `contactId`) in a form-level error alert, and keep the owner's input. |
| AC-028 | WHEN the API responds 400 with a `contactId` entry to an add request (the contact no longer exists) THE SYSTEM SHALL show an error alert saying this contact no longer exists, with a link to the contacts list page, and SHALL NOT show the API's `contactId` message under any field. |
| AC-029 | WHEN an add request ends in an unexpected failure THE SYSTEM SHALL show a form-level error alert saying the to-do couldn't be added and to try again, keep the owner's input, and re-enable "Add to-do". |
| AC-030 | WHEN an add-form field shows an error THE SYSTEM SHALL mark it invalid (`aria-invalid="true"`) and link the error to it (`aria-describedby`); WHEN a submit is blocked by field errors THE SYSTEM SHALL move focus to the first field in form order that shows an error; and WHILE a submit has failed, WHEN the owner edits a field so it satisfies its rules THE SYSTEM SHALL remove that field's error without another submit. |
| AC-031 | WHEN the owner submits the add form again after a failed add THE SYSTEM SHALL clear the previous server errors before showing the outcome of the new attempt. |

### Detail page: complete and reopen
| ID | Criterion |
|---|---|
| AC-032 | WHEN the owner ticks the checkbox of an open to-do THE SYSTEM SHALL send one `POST /api/todos/{todoId}/complete` and, when the API responds 200, show that checkbox checked. |
| AC-033 | WHEN the owner unticks the checkbox of a done to-do THE SYSTEM SHALL send one `POST /api/todos/{todoId}/reopen` and, when the API responds 200, show that checkbox unchecked. |
| AC-034 | WHILE a complete or reopen request for a to-do is in progress, THE SYSTEM SHALL disable that to-do's checkbox and keep showing its previous state, and SHALL keep the other to-dos' checkboxes enabled. |
| AC-035 | WHEN a complete or reopen request responds 404 (the to-do was deleted elsewhere) THE SYSTEM SHALL show an error alert saying the to-do no longer exists and request the contact's to-dos again, so the deleted to-do disappears. |
| AC-036 | WHEN a complete or reopen request ends in an unexpected failure THE SYSTEM SHALL show an error alert `Couldn't update "{title}". Try again.`, show the checkbox in its previous state, and re-enable it. |

### Edit page
| ID | Criterion |
|---|---|
| AC-037 | WHEN the owner activates "Edit" on the detail page, or opens `/contacts/{id}/edit` directly, THE SYSTEM SHALL show an "Edit contact" heading and the contact form with the six fields prefilled from the contact (`null` as empty), First name marked required, a "Save" button, and a "Cancel" control. |
| AC-038 | WHILE the edit page's contact request has not completed, THE SYSTEM SHALL show the loading indicator of AC-006 and no form; WHEN it responds 404 (including a non-GUID id) THE SYSTEM SHALL show the "Contact not found" state of AC-008 and no form; WHEN it ends in an unexpected failure THE SYSTEM SHALL show the error alert and "Try again" of AC-009 and AC-010 and no form. |
| AC-039 | WHEN the owner submits the edit form with values that break a client rule THE SYSTEM SHALL show the same errors, error marking, and focus behavior as the create form (spec 004 AC-030 to AC-037) and SHALL NOT send an update request. |
| AC-040 | WHEN the owner submits a valid edit form THE SYSTEM SHALL send one `PUT /api/contacts/{id}` with all six fields trimmed and blank optional fields as `null`, including when no value was changed. |
| AC-041 | WHILE an update request is in progress, THE SYSTEM SHALL disable "Save" and show that saving is in progress, so a second click or Enter does not send a second request. |
| AC-042 | WHEN the API responds 400 with an `errors` dictionary to an update THE SYSTEM SHALL show each message verbatim under the matching field, show any key that matches no field in a form-level error alert, keep the owner's input, and stay on the edit page. |
| AC-043 | WHEN the API responds 409 to an update THE SYSTEM SHALL show `A contact with this email already exists.` under Email, mark Email invalid, keep the owner's input, and stay on the edit page. |
| AC-044 | WHEN the API responds 404 to an update (the contact was deleted after the edit page loaded) THE SYSTEM SHALL show a form-level error alert saying this contact no longer exists so the changes can't be saved, with a link to the contacts list page, keep the owner's input, and stay on the edit page. |
| AC-045 | WHEN an update ends in an unexpected failure THE SYSTEM SHALL show a form-level error alert saying the contact couldn't be saved and to try again, keep the owner's input, re-enable "Save", and stay on the edit page. |
| AC-046 | WHEN the owner submits the edit form again after a failed update THE SYSTEM SHALL clear the previous server errors before showing the outcome of the new attempt. |
| AC-047 | WHEN the API responds 200 to an update THE SYSTEM SHALL navigate to `/contacts/{id}`, replacing the edit page in the history (so Back doesn't return to the edit form), show `Contact "{display name}" updated.` in the Notifications region using the saved name, and show the updated values, not values cached before the update. |
| AC-048 | WHEN the owner opens the contacts list after a successful update THE SYSTEM SHALL fetch the list from the API again rather than show a list cached before the update. |
| AC-049 | WHILE the edit form is shown, WHEN the contact's data is fetched again in the background THE SYSTEM SHALL keep the values the owner has typed and SHALL NOT reset the form. |
| AC-050 | WHEN the owner activates "Cancel" on the edit page while no update is in progress THE SYSTEM SHALL navigate to the contact's detail page without sending an update request, whether or not the form was changed. |

### Create page changes (spec 004 carry-overs)
| ID | Criterion |
|---|---|
| AC-051 | WHILE a create request (create page) or an update request (edit page) is in progress, THE SYSTEM SHALL show "Cancel" as disabled (`aria-disabled="true"` or `disabled`) and activating it SHALL NOT navigate (Finding 31). |
| AC-052 | WHEN the API responds 201 to a create request THE SYSTEM SHALL navigate to the new contact's detail page `/contacts/{newId}`, replacing the create page in the history (so Back returns to the page before the create page, not the create form), and show `Contact "{display name}" created.` in the Notifications region. Supersedes spec 004 AC-045 (U4). |
| AC-053 | WHEN the owner opens the contacts list after a successful create THE SYSTEM SHALL fetch the list from the API again rather than show a list cached before the create. Replaces spec 004 AC-046, whose "returns to the list" trigger no longer exists. |
| AC-054 | WHEN the create or edit form is shown THE SYSTEM SHALL render Email as an email-type input (`type="email"`) whose role is still `textbox`, while the app's own rules and messages stay the only validation shown (no browser validation bubble blocks submit) (Nit 24; Q8). |

### Delete
| ID | Criterion |
|---|---|
| AC-055 | WHEN the owner activates "Delete contact" THE SYSTEM SHALL open the delete dialog per Definitions (role `dialog`, name `Delete "{display name}"?`, the to-dos warning, "Delete" and "Cancel" buttons), move focus to its "Cancel" button, and SHALL NOT send a delete request yet. |
| AC-056 | WHEN the owner activates the dialog's "Cancel" or presses Escape while no delete request is in progress THE SYSTEM SHALL close the dialog without sending a delete request and return focus to the "Delete contact" button. |
| AC-057 | WHEN the owner activates the dialog's "Delete" THE SYSTEM SHALL send one `DELETE /api/contacts/{id}`, and WHILE it is in progress SHALL disable both dialog buttons, show that deleting is in progress (`Deleting…`), and keep the dialog open when Escape is pressed. |
| AC-058 | WHEN the API responds 204 to the delete THE SYSTEM SHALL navigate to the contacts list page (page 1, no search), replacing the detail page in the history (so Back doesn't return to the deleted contact), show `Contact "{display name}" deleted.` in the Notifications region, and fetch the list from the API again so the deleted contact is not shown. |
| AC-059 | WHEN the API responds 404 to the delete (the contact was already deleted) THE SYSTEM SHALL behave as in AC-058 (Q9). |
| AC-060 | WHEN the delete ends in an unexpected failure THE SYSTEM SHALL keep the dialog open, show an error alert inside it saying the contact couldn't be deleted and to try again, re-enable its buttons, and stay on the detail page. |

### Data loading retry policy (app-wide)
| ID | Criterion |
|---|---|
| AC-061 | WHEN any data load in the running app (a query, such as the contacts list, a contact, or a contact's to-dos) fails with a 4xx response THE SYSTEM SHALL NOT retry it and SHALL show the page's not-found or error state after that one attempt; WHEN it fails with any other failure (5xx, network failure, unreadable response) THE SYSTEM SHALL retry it at most once before showing the error state. Added 2026-12-07 (Q6). Applies to the app's own query configuration, not only to the test providers (which keep `retry: false`). |

## Non-functional requirements
| ID | Requirement | How verified |
|---|---|---|
| NFR-001 | Every AC is covered by a component or unit test that renders through the shared test providers and mocks HTTP at the network level (MSW), never by mocking `fetch` or the data hooks; error responses are shaped as ProblemDetails (`application/problem+json`); test names carry the AC ID. | Reviewer checks tests against `docs/conventions.md` (Frontend tests). |
| NFR-002 | Every interactive element and message used in the ACs is found by role, label, or visible text (no test ids). | Tests query only by role, label, or text. |
| NFR-003 | All HTTP goes through the shared API client with relative `/api/...` URLs; no component calls `fetch`. | Reviewer inspection. |
| NFR-004 | Lint, typecheck, frontend tests, and the production build pass (`LINT_CMD`, `TYPECHECK_CMD`, `FRONTEND_TEST_CMD`, `BUILD_CMD`). The backend suite is untouched and still passes. | Commands in each task's evidence. |
| NFR-005 | No contact or to-do field values are written to the browser console or logs by the app. | Reviewer inspection. |
| NFR-006 | Every error alert (role `alert`) in the web app, including spec 004's list load error and create-form alert, uses one shared error style (error colour, consistent spacing, no extra paragraph margins inside), defined once (Finding 32). | Reviewer inspection that one shared style is used; owner's visual check in NFR-008. |
| NFR-007 | The delete dialog is modal for keyboard and assistive-technology users: while it is open, Tab and Shift+Tab keep focus inside it and the rest of the page can't be reached or activated. | Component test where the test environment supports it; otherwise the owner's keyboard check in NFR-008, recorded in the review. |
| NFR-008 | Manual check against the real API (`DEV_API_CMD` + `DEV_WEB_CMD`), recorded in the final review: create a contact and land on its page; add a to-do with and without a due date, and confirm that a partly entered due date is rejected with `Must be a valid date.` rather than dropped (AC-023, Q5); complete and reopen it; edit the contact (including clearing a field and a 409 on a duplicate email); delete a contact that has to-dos and confirm via the API that those to-dos still exist with `contactId` `null`; with a screen reader, confirm the created, updated, deleted and to-do-added notices are announced and the dialog's focus behavior; check that done to-dos are visually distinguished and error alerts look alike. | Recorded in the final review; not a CI gate. |

## Constraints & assumptions
- **Web only.** Every task in the plan touches only `web/`. No API change is needed (see "API fit"); if implementation finds one, stop and raise it rather than add API scope.
- **API fit** (checked against `src/MicroCrm.Api/` on 2026-12-07): `GET /api/contacts/{id}` 200/404 (a non-GUID id gets 404 from the route constraint); `PUT /api/contacts/{id}` 200/400/404/409, check order body, fields, existence, email conflict, and 404 when the contact is deleted between read and save; `DELETE /api/contacts/{id}` 204 with an empty body or 404, unlinking the contact's to-dos atomically (ADR-0008); `GET /api/contacts/{id}/todos` paged, `pageSize` at most 100, 404 for an unknown contact; `POST /api/todos` 201/400, an unknown or concurrently deleted contact is a 400 `contactId` entry `Must refer to an existing contact.`; `POST /api/todos/{id}/complete|reopen` 200 (idempotent) or 404. No gap found.
- The shared API client today offers only GET and POST and expects a JSON body on success; the plan must add PUT and DELETE and handle the empty 204 body. This is web-client work, not an API change.
- **Concurrency is last-write-wins** (spec 002): saving the edit form overwrites changes another client made after the page loaded, without warning. Only a deleted contact is detected (AC-044, AC-018, AC-028, AC-059).
- **Due dates are strings** (ADR-0007, conventions): the web app sends and shows `dueDate` as the `YYYY-MM-DD` string and never passes it through `new Date(...)` or similar. AC-019 is to be tested under a non-UTC time zone.
- **Spec 004 changes.** AC-052 supersedes spec 004 AC-045 and AC-053 replaces spec 004 AC-046 (U4). The spec 004 tests named for AC-045 and AC-046 in `web/src/features/contacts/NewContactPage.test.tsx` (`returns to /contacts with no search or page and confirms the new contact by full name`, `names a first-name-only contact by first name alone`, `shows no confirmation on the list before any create`, `stays on the create page and shows no confirmation while the POST is held`, `shows the confirmation for well-formed state (proves the harness)`, the `shows no confirmation and still renders the list for %s as state` table, and `shows the loading state, not a stale table, while the second GET is held, then the new row`) are rewritten against AC-052/AC-053, as a spec change, not a weakening. Spec 004 AC-047 (Cancel goes to the list) still holds when no request is in progress. The documenter marks spec 004 AC-045/AC-046 as superseded when this spec is documented.
- **Notifications region and existing tests (Q7, owner decision 2026-12-07).** Spec 004 tests that assert "no element with role `status`" (the four assertions in `ContactsPage.test.tsx` lines 160 and 173 and `ContactsPage.search.test.tsx` lines 396 and 453, for spec 004 AC-008 and AC-049) would also match the always-present Notifications region. They are narrowed to the `Loading contacts…` indicator, which keeps what they prove. **The owner confirmed this is a spec change, not a weakening** (constitution §2).
- **Nit 28:** when the plan adds the update request mapping next to `contactFormRules`, its unit tests include a row showing a blank first name maps to an empty string, never `null`, for both create and update mappings. Plan-level; no AC.
- **Nit 24** is decided by AC-054 (Q8, owner decision 2026-12-07). jsdom sanitizes email-input values (strips line breaks and leading/trailing whitespace), so spec 004 page tests that type padded emails move their email-trimming assertions to the unit tests of the form rules as needed; the plan checks each. **The owner confirmed this move is a spec change, not a weakening**: the trimming rule stays tested, at the unit level.
- The edit form reuses the create form rather than adding a second one; client rules and messages stay defined once.
- **Retry policy (AC-061, Q6).** The test `QueryClient` keeps `retry: false`. AC-061 is about the running app's own query configuration, so the plan must make that configuration testable on its own (for example a unit test of the retry decision, or a test rendering with the app's configuration). It absorbs the roadmap's "TanStack Query retry policy" follow-up row. Mutations keep TanStack's default of no retry.
- A modal dialog in jsdom: native `<dialog>` modality and focus containment are only partly implemented in jsdom, so NFR-007 may need the manual check. The plan chooses the technique; no new dependency is assumed (a new one needs a plan entry and ADR, constitution §5).
- Single user, no auth. Plain CSS modules. Vite proxies `/api` in development.

## Open questions
None.

### Resolved by the owner (2026-12-07, all as recommended)
- [x] Q1: (a) One to-do list in the API's order (due date, then creation), open and done mixed; done items checked and visually distinguished (AC-013). Rejected: (b) open first, re-sorted in the browser; (c) two sections from two status-filtered requests.
- [x] Q2: (a) Up to 100 to-dos in one request, with `Showing {shown} of {totalCount} to-dos.` when there are more, and no paging on the contact page (AC-012, AC-014). Rejected: (b) 20 per page with Previous/Next.
- [x] Q3: (a) No overdue marker on the contact page; deferred to spec 006, which decides local vs UTC "today" (ADR-0007, spec 003 Q2). Rejected: (b) mark overdue using the browser's local date.
- [x] Q4: (a) The add form has Title and Due date only; notes are neither entered nor shown (AC-020, AC-024). Rejected: (b) also Notes.
- [x] Q5: (a) Due date uses the browser's native date picker (`type="date"`), which yields `YYYY-MM-DD` or empty; the app still rejects an incomplete entry rather than silently dropping it (AC-023). jsdom can't simulate a partial date entry, so that part of AC-023 is checked by a unit test of the rule plus the owner's manual check (NFR-008). Rejected: (b) a text box with a `YYYY-MM-DD` placeholder.
- [x] Q6: (b) Pulled the roadmap retry-policy follow-up into this spec as AC-061: app-wide, no retry for data loads on 4xx, at most one retry on other failures. Rejected: (a) leave it to the roadmap follow-up.
- [x] Q7: (a) One always-present `status` region named "Notifications" in the app shell for all notices (AC-004). The four spec 004 "no role `status`" assertions are narrowed to the `Loading contacts…` indicator; the owner confirmed this is a spec change, not a weakening (see Constraints). Rejected: (b) per-page notices inserted only when shown.
- [x] Q8: (a) Email is `type="email"` on the create and edit forms (AC-054). Spec 004 page-level email-trimming checks move to unit tests as needed, because jsdom sanitizes email values; the owner confirmed this is a spec change, not a weakening (see Constraints). Rejected: (b) keep `type="text"`.
- [x] Q9: (a) A 404 on delete (already deleted) is treated as deleted: go to the list with the "deleted" notice (AC-059). Rejected: (b) an error in the dialog.

### Resolved by the user (2026-12-07)
- [x] U1: To-dos on the contact page are list, add (already linked to this contact), and complete/reopen. Full to-do edit and delete are out of scope (spec 006).
- [x] U2: Edit is a separate page at `/contacts/{id}/edit` reusing the spec 004 create form, prefilled; saving returns to the detail page with a confirmation.
- [x] U3: Delete uses an accessible confirm dialog (not `window.confirm`) that warns the to-dos are kept but unlinked; on confirm, go to the contacts list with a "deleted" notice.
- [x] U4: After create, navigate with replace to the new contact's detail page with a "created" notice (resolves spec 004 Q7; supersedes spec 004 AC-045 and replaces AC-046).

## Implementation notes
Built on `feat/005-web-contact-detail-edit-delete` (T-01 to T-21, FINAL review APPROVE 2026-12-08). Web only; no API, dependency or migration change. Modules (under `web/src/`):
- `api/client.ts` (`apiPut`, `apiDelete`, 204 to `undefined`, `isNotFound`), `api/types.ts` (`Todo`, `CreateTodoRequest`, `UpdateContactRequest`)
- `lib/queryClient.ts` (`shouldRetryQuery`, `refetchUnlessNotFound`, `createQueryClient`; AC-061), `lib/notice.ts` + `lib/useNoticeHere.ts` (notices in history state; AC-004, AC-005)
- `components/AppLayout.tsx` (Notifications region), `components/ErrorAlert.tsx` (NFR-006), `components/ModalDialog.tsx` (ADR-0011; NFR-007)
- `features/contacts/`: `ContactDetailPage`, `EditContactPage`, `ContactForm` (`initialValues`, `type="email"`, Cancel disabled while saving), `DeleteContactDialog`, `ContactLoadState.tsx`, `ContactNotFound`, `ContactDetails`, `useContacts.ts` (`contactKeys`, `useContact`, `useUpdateContact`, `useDeleteContact(id, onDeleted)`), `contactNotices.ts`
- `features/todos/`: `ContactTodosSection`, `TodoItem`, `AddTodoForm`, `useTodos.ts` (`todoKeys`), `todoFormRules`, `todoFormErrors`, `todoText`

Tests: co-located `*.test.ts(x)` (571 web tests in 26 files; backend untouched, 649 pass). AC to test mapping: `tasks.md` Traceability and the roll-up in `review.md` (FINAL). AC IDs repeat across specs, so find tests through those tables, not by grepping an AC ID.

As-built details worth knowing (full text in `plan.md`, "As built" notes, `docs/architecture.md` and `docs/conventions.md`):
- The detail page is error first and the edit page is data first (typed values survive a failed background refetch, AC-049); both use `contactLoadState`.
- The add form sits directly under the `To-dos` heading, above the list (owner decision, T-10).
- A 404 is final for focus and reconnect refetches (T-21); focus returns to a toggled checkbox, or to the "no longer exists" alert on a 404 (owner decision, T-13/T-14).
- Spec 004 AC-045 and AC-046 are superseded by AC-052 and AC-053 here; the spec 004 test edits are recorded in `specs/004-web-contacts-list-create/spec.md`.

Open follow-ups (none block this spec; in `docs/roadmap.md`): the to-dos section alert cleared on success (can hide another item's failure); `Content-Type` sent with no body; optional test nits; Bash `PreToolUse` guard for the harness (urgent).

**Pending before Status becomes Done:** the owner runs the NFR-008 checklist (`tasks.md`, FINAL, steps 1 to 10, including the real-browser dialog, screen-reader announcements and the partial due-date entry that jsdom can't simulate) and records pass/fail in `review.md`.
