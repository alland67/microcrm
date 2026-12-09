---
name: notice-clear-on-start
description: MicroCRM section/page notices keyed by kind (e.g. isGone) must be cleared when a new action starts; otherwise a repeat failure doesn't refocus or re-announce (005 T-14)
metadata:
  type: project
---

In 005 T-14 (2026-12-08), the complete/reopen section notice was cleared only on success, but plan.md:76 says "cleared when any item starts". The focus effect depended on `[isGone]`. A second 404 on another item left `isGone` true, so nothing refocused and keyboard focus stayed on body. The alert was the same DOM node with the same text, so nothing was re-announced. Rated Blocking (the test-writer adds a second-404 test, then the implementer adds a hook-level `onMutate` clear).

**Why:** effects keyed on a derived boolean, and alerts that reuse the same node, only fire on the first occurrence. Tests usually cover only one failure.

**How to apply:** for any notice/alert/focus effect, probe the same failure twice in a row, on the same item and on another item. Check that the plan's clear point (start vs. success) is implemented literally. Also check that "only if focus on body" guards have a negative test. Related: [[render-rule-predicates]], [[server-error-form-parity]].

Resolved in T-14 fix cycle 1 (2026-12-08): `onStart` is passed as the hook-level `onMutate` and clears the notice. Use the "alert lifecycle and focus ownership" describe in `ContactTodosSection.toggle.test.tsx` as the template. The concurrency probes I reused were: a second 404 while the first refetch is held, two pending at once, and a focused alert cleared by another item's 200 or 500.
