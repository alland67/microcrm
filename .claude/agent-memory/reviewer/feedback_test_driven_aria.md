---
name: test-driven-aria-attributes
description: In MicroCRM web/, watch for production aria-* attributes added only so a test's getByRole name query works (e.g. aria-label on dt for role term)
metadata:
  type: project
---

In 005 T-04 the implementer added `aria-label={label}` to every `<dt>` because the test used `getByRole('term', { name })`. The `term` role takes its name from author only, so `dom-accessibility-api` gives `""` for a bare `<dt>Notes</dt>`. The attribute duplicated the visible text only to satisfy the test.

**Why:** conventions say query the way a user would. Markup that only serves tests drifts from the visible text, and the plan's UI table lists `aria-label` explicitly where it's wanted.

**How to apply:** when a diff adds `aria-label` or `aria-labelledby` that the plan's "Exact UI text and roles" table doesn't call for, check whether a test query depends on it. Rate it Should-fix: the test-writer re-queries by text, then the implementer drops the attribute. Also, jsdom can't prove CSS-only behavior (e.g. `white-space` keeping line breaks), so mark that coverage as by inspection.
