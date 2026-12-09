---
name: client-vs-server-message
description: When a client validation message changes, server-400 MSW fixtures must keep the real API text; grep docs/CHANGELOG for the old string
metadata:
  type: feedback
---

When a web client message diverges from the API's ADR-0006 message (spec 005 T-22: `Must be a valid date.` vs API `Must be a valid date in YYYY-MM-DD format.`), check each test constant by role: client-rule assertions change, MSW `validationProblem` fixtures must not. tasks.md once told the test-writer to change the server fixtures too (self-contradictory).

**Why:** changing fixtures would make the "server message shown verbatim" tests meaningless; docs (CHANGELOG, conventions "ADR-0006 texts, once", plan snippets) kept the old text.

**How to apply:** grep the old string across web/src, docs, CHANGELOG.md, specs plan.md; compare against src/ API constant. Related: [[feedback_plan_mutation_lists]].
