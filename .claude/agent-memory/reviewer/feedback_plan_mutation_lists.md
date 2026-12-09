---
name: plan-case-lists-leave-mutants
description: MicroCRM plans enumerate unit-test cases for validators (dates, lengths); mutate each guard, since plan lists often miss day 00, other 30-day months, leading anchors
metadata:
  type: project
---

In 005 T-10 the plan's `isValidDateOnly` case list passed review as written, but three mutants survived: `day >= 0`, 30-day months reduced to `[4]`, and a dropped `^` anchor (`12026-03-01`). I rated it Should-fix for the test-writer, with the exact extra rows.

**Why:** the test-writer copies the plan's list verbatim, so gaps in the plan become test gaps.

**How to apply:** for any pure validator, mutate every comparison bound and regex anchor in a scratch copy, not only the cases the plan names. jsdom-only gaps (`validity.badInput`, `noValidate`) are expected survivors; confirm that NFR-008 lists them. Related: [[tz-guard-needs-forks-pool]] (scratch recipe).
