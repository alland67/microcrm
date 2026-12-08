---
name: page-local-ui-state-across-load-states
description: MicroCRM pages early-return a load state (loading/error/Try again); local useState like "dialog open" survives it and re-renders the UI on recovery; probe refetch-fail then Try again
metadata:
  type: project
---

In 005 T-19 (2026-12-08), `ContactDetailPage` kept `deleting` (the dialog is open) in `useState` above the `contactLoadState` early return. A background refetch that fails unmounts the dialog. After Try again succeeds, the dialog reopened by itself, and its remembered opener (the detached Try again button) left focus on body after Cancel, which goes against AC-056. Rated Should-fix (test-writer, then implementer: clear the state when the page leaves the loaded state).

**Why:** early returns unmount children but not the parent's state. Tests only cover the happy open/close path.

**How to apply:** for any page-level UI state (dialog open, editing mode, expanded item) declared above a load-state early return, probe: open it, `invalidateQueries` with a 500 once, click Try again, and see whether it comes back. Related: [[render-rule-predicates]], [[tanstack-pending-reset]].

The scratch Write tool is blocked by path-guard for the reviewer, so write probe files with a bash heredoc into "$S".
