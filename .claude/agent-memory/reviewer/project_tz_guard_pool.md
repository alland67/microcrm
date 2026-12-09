---
name: tz-guard-needs-forks-pool
description: MicroCRM web AC-019-style tests set process.env.TZ at runtime; this only works under Vitest's forks pool, not threads/vmThreads (verified 2026-12-07)
metadata:
  type: project
---

Spec 005 T-08 added time-zone tests for dates: an `it.each` over Pacific/Pago_Pago and Pacific/Kiritimati that sets `process.env.TZ` and restores it in `onTestFinished`. I checked with a node probe. A runtime TZ change takes effect in the main thread of a process, but not inside a `worker_threads` worker. The guard works because `web/vite.config.ts` sets no pool, so Vitest uses its default `forks` (child processes). Vitest prints advice to switch to `vmThreads`, which would make the guard silently meaningless.

Mutation check (scratch copy of web/ with `node_modules` symlinked; the dev machine's zone is EST): local getters on `new Date(str)` fail Pago_Pago. `new Date(y, m-1, d).toISOString()` fails only Kiritimati. So the east-of-UTC row matters.

**Why:** this guard is the only thing that proves AC-019 (no day shift). If it degrades, nothing fails.

**How to apply:** if a diff touches `vite.config.ts` `test.pool`, or adds TZ-based tests, flag that the TZ guards need forks. To mutation-test without touching the repo, `cp -R` web/src and the config files to the scratchpad, symlink node_modules, and run `npx vitest run <file>` there. Related: [[spec-test-edit-whitelist]].
