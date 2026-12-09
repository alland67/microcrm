---
name: final-traceability-rollup
description: FINAL review recipe - build the AC roll-up only from test titles ADDED on the branch, since AC IDs restart per spec and older-spec files carry colliding tags
metadata:
  type: feedback
---

At the 005 FINAL (2026-12-08), AC IDs restart per spec, so files like `NewContactPage.test.tsx` hold spec 004 `[AC-038]`/`[AC-044]` next to spec 005 `[AC-051]`/`[AC-052]`. A plain grep across files counts the wrong spec's tests.

**Why:** a roll-up built from all tags makes ACs look covered when they aren't, and it hides gaps.

**How to apply:** pipe `git diff -U0 main...HEAD -- 'web/src/*.test.ts' 'web/src/*.test.tsx'` into a short python script. It keeps only `+` lines and maps each `[AC-nnn, ...]` tag in an `it(`/`describe(` title to its file, then lists missing IDs. Comments can carry older-spec tags (the item-6 comment cited spec 004 `[AC-038]`), so check stray hits by eye. Also at FINAL:
- check `-` lines in every pre-existing test or helper file, not only the whitelisted ones;
- classify deferred nits as must-fix / document / follow-up;
- merge the task reviews' extra manual steps into the NFR manual checklist in review.md.

Implementers in this repo often move plan-specified "page per-call onSuccess" cache work into a hook-level onSuccess. That's usually better, but it's plan drift for the documenter. Related: [[spec-test-edit-whitelist]], [[shared-predicate-wiring]].
