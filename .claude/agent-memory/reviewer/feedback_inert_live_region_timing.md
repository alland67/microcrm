---
name: inert-live-region-timing
description: MicroCRM ModalDialog restores `inert` in a passive effect cleanup; a notice set by the same navigation lands in the Notifications live region while #root is still inert
metadata:
  type: project
---

In 005 T-20 (2026-12-08), a successful delete navigates to `/contacts` with a notice. A `MutationObserver` probe on the `Notifications` region showed that, when the text was inserted, `#root` still had `inert`. `ModalDialog`'s open/restore is a `useEffect`, and for commits from a fetch resolution (non-discrete), passive cleanups run in a later task. Switching to `useLayoutEffect` fixed it, and the tests stayed green. Rated Should-fix (test-writer, then implementer), plus an NFR-008 manual screen-reader check.

**Why:** screen readers skip changes in inert subtrees. When `inert` lifts, the text is already present, so nothing is announced.

**How to apply:** whenever a dialog's action navigates or sets a notice while the dialog unmounts (spec 006 to-do delete reuses ModalDialog), probe with a MutationObserver that walks the live region's ancestors for `[inert]`. Write probe output with `appendFileSync` to a scratch file, because console output is suppressed in this repo's test runs. Related: [[notice-clear-on-start]], [[page-local-ui-state-across-load-states]].

Also seen in T-20: the "exactly one GET of the deleted contact" assertion can't detect "remove caches before navigating". `removeQueries` doesn't notify observers, so nothing re-renders the page in the gap. Treat order claims in a plan's risk section as correct by inspection unless a probe proves otherwise.
