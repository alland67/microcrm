---
name: spec-test-edit-whitelist
description: In MicroCRM, plan.md lists allowed edits to earlier specs' tests by line/name; reviewer must diff those files and confirm only whitelisted hunks changed
metadata:
  type: project
---

Specs that change earlier behavior (e.g. 005 changing spec 004 notices) list every allowed edit to older tests in plan.md "Spec NNN test changes" and repeat them per task in tasks.md, by HEAD line number or test name. Anything else edited in an older spec's tests is a constitution §2 weakening (Blocking).

**Why:** owner approves these as spec changes, not weakenings; the reviewer is the gate that nothing else slipped in.

**How to apply:** `git diff` the older test files, map each hunk's `-` line to the whitelisted HEAD line numbers, and check moved tables keep every row (plus any added rows). Also watch for leftover dead helpers/params after moved tests (seen in 005 T-03: `renderAt` `ui` param).

Exception path (005 T-06, 2026-12-07): when a whitelisted-out edit is forced by an AC, the implementer goes BLOCKED and the owner approves the exact line. The reviewer then records the approval in review.md so FINAL counts it as an addition to the whitelist. Example: wrapping the Name in a `Link` broke `findByText(..., { selector: 'td' })` in spec 004. It became `findByRole('cell', { name })`, which is the same strength. At FINAL, check review.md for these approved additions before flagging extra hunks.

Rewritten tests that pass at RED (005 T-07): when a superseding AC changes the destination, find which rewritten tests still pass against the old code, e.g. a test that asserts only the notice text. Confirm some other test pins the new behavior. If one does, rate the gap a Nit. Cache-removal tests are meaningful here because the test `QueryClient` keeps the default `gcTime`.
