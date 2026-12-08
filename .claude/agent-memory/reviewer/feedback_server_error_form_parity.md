---
name: server-error-form-parity
description: MicroCRM forms with server errors (AddTodoForm, edit forms) must match ContactForm's semantics; check hasFailedSubmit on server failure, per-field clear, clear on client-blocked resubmit
metadata:
  type: project
---

In 005 T-12 (2026-12-07), `AddTodoForm` was given its own server-error state (a per-call `onError` on `mutate`), separate from spec 004's `ContactForm`, and it missed one rule. `ContactForm` sets `hasFailedSubmit(true)` when server errors arrive, and plan.md:71 says to revalidate "after the first failed submit (client or server)". The add form didn't, so after a 400 or 500, clearing Title showed no `Required.`. I rated it Blocking (test-writer, then implementer).

Two more mutants survived. Clearing **all** server field errors on any edit (when only the edited field's should go) passed the tests. So did skipping the server-error clear on a client-blocked resubmit.

**Why:** each new form re-implements the server-error rules by hand, and the tests only cover the happy single-field path.

**How to apply:** for any form that shows server errors (T-15+ edit form, todo edits), run three scratch probes. (1) After a server failure, clear a required field: does a live client error appear? (2) With two server field errors, edit one: does the other stay? (3) After a server error, do a client-blocked resubmit: is the old alert gone? Client-vs-server precedence is usually an equivalent mutant, so don't flag it. Related: [[plan-case-lists-leave-mutants]], [[tz-guard-needs-forks-pool]] (scratch recipe).

Resolved in T-12 fix cycle 1 (2026-12-08). All three mutants are now killed by the "add form re-checks after a failed add" describe in `ContactTodosSection.add.test.tsx`. Use it as the template for the edit forms.

T-18 (2026-12-08), edit page on the shared ContactForm: parity holds. The `hasFailedSubmit` mutant is killed by a spec 004 create test. New lesson: each extra alert **branch** (here `contactGone`, rendered separately from the `form` alert) needs its own client-blocked-resubmit probe. Dropping `!serverHidden` from the gone branch survived, because the test only used a 500. Rated Should-fix (test-writer). Errors derived from `mutation.error` via `useMemo` clear on a new `mutate`, since the new mutation starts with `error: null`; client-blocked resubmits rely on the form's `serverHidden`.
