# 005: Review log

## T-01: 2026-12-07: APPROVE

**Scope reviewed:** uncommitted working tree on `feat/005-web-contact-detail-edit-delete` against 6511b2c: `web/src/api/client.ts` and `web/src/api/client.test.ts`. The diff also has the tasks.md status `[~]`. No dependency changes (`package.json` / lockfile untouched). `.vscode/` is untracked and not part of this task.

**Checks:** `FRONTEND_TEST_CMD` pass, 313/313 (13 files; `client.test.ts` has 41) · `LINT_CMD` pass (dotnet format clean, oxlint clean) · `TYPECHECK_CMD` pass · web `BUILD_CMD` pass · `prettier --check` clean on both files. The orchestrator reported the backend at 649/649. The backend is untouched, so I didn't rerun it. `fetch(` appears only in `api/client.ts`, and `web/src` has no `console.`.

**Plan conformance:** the signatures match plan "API client, additions" exactly: `apiPut<TResponse>(path, body, options?)`, `apiDelete(path, options?): Promise<void>` and `isNotFound(error: unknown): error is ApiError`. PUT sends `Content-Type` and `JSON.stringify(body)`, and DELETE sends neither. Every method sends `Accept`. A 204 resolves `undefined` for any method without reading the body, and other 2xx responses keep the non-JSON → `unexpected` rule. Error classification is unchanged: a 404 stays `kind: 'unexpected'`. The diff only adds tests, so no spec 004 test was edited (including `rejects a 404 problem as kind unexpected with its status [AC-043]`). The code is minimal: no hooks, routes, or extra kinds.

**Coverage against the T-01 test list:** each bullet in tasks.md has a matching test (`client.test.ts:263-367`).

| AC / NFR (foundation) | Test(s) | Adequate? |
|---|---|---|
| AC-040 (PUT) | `apiPut sends PUT ... [AC-035]` (:263); 409 → conflict (:287); 400 → validation (:296) | yes. Tags are off, see finding 1 |
| AC-057 / AC-058 (DELETE, 204) | `apiDelete sends DELETE ... empty 204 [AC-057]` (:307); `apiPost resolves undefined for a 204 ... [AC-018]` (:331) | yes. Tag on :331 is off, see finding 1 |
| AC-008 / AC-018 / AC-044 / AC-059 (404 → `isNotFound`) | `apiDelete rejects a 404 ... isNotFound is true [AC-059]` (:339); `isNotFound is false for %s [AC-008]` table (:349) | yes. One survivor, see finding 2 |
| NFR-003 | existing Accept/path tests; Accept asserted on PUT and DELETE; grep | yes |
| NFR-005 | `keeps request values out of the error message of a failed apiPut` (:359); grep | yes |

**Mutation (scratch copy, 9 mutants on `client.ts`):** 8 killed: 204 branch removed (2 tests fail), 204 rule keyed on DELETE instead of status (1), PUT without Content-Type (1), DELETE sending a body (1), `apiPut` sending POST (3), `isNotFound` on any status ≥ 400 (2), `isNotFound` true for any `ApiError` (3), empty-body rule applied to every 2xx (4). One survived: dropping the `instanceof ApiError` check in favor of a duck-typed `status === 404` (finding 2).

**Findings:**
| # | Severity | Owner | Location | Issue | Expected fix |
|---|---|---|---|---|---|
| 1 | Should-fix | test-writer | web/src/api/client.test.ts:263, 287, 296, 331 | The spec 004 T-01 review accepted foundation tags that name the downstream AC. That only works for traceability when the tag names the AC that actually depends on the behavior. Four tags here point at the wrong AC. `:263` (apiPut sends PUT) is tagged `[AC-035]`, but AC-035 is the to-do complete/reopen 404, which is a POST. PUT is AC-040. `:287` (PUT 409) is tagged `[AC-040]`, but the update 409 is AC-043. `:296` (PUT 400 validation) is tagged `[AC-040]`, but the update 400 is AC-042. `:331` (apiPost 204) is tagged `[AC-018]`, but AC-018 is a to-dos GET 404 and has nothing to do with a 204. The per-status 204 rule backs AC-058. Wrong tags will mislead the FINAL traceability matrix and anyone grepping an AC ID. The other tags are acceptable: AC-057 on the DELETE test, AC-059 on the delete 404, AC-008 on the `isNotFound` false table, and the NFR tags. | Retag only: `:263` → `[AC-040]`, `:287` → `[AC-043]`, `:296` → `[AC-042]`, `:331` → `[AC-058]`. The names keep the same meaning and no assertion changes. |
| 2 | Nit | test-writer | web/src/api/client.test.ts:349-357 | The `isNotFound` false table has no non-`ApiError` value that carries `status: 404`. A duck-typed `(error as any)?.status === 404` therefore passes all 41 tests, and the `instanceof ApiError` guard that the plan's type predicate relies on isn't pinned. The table covers every row tasks.md lists, so this isn't required. | Optional: add the row `['a plain object with status 404', { status: 404 }]`. |
| 3 | Nit | implementer | web/src/api/client.ts:139-142 | `return undefined as T` means `apiPost<Contact>` / `apiPut<Contact>` are typed as never `undefined`, even though a 204 makes them resolve `undefined`. This is harmless for this spec's endpoints (PUT and the POSTs answer 200/201, per the plan's HTTP table), and the plan mandates a per-status rule. | No change needed now. If a later spec adds a 204 POST or PUT, type that call as `apiPost<void>`. |

**Notes:**
- TDD discipline: the work is uncommitted, so I can't confirm from history that RED came before GREEN. The mutation results show that the new tests do demand the new code: removing the 204 branch, the PUT method, the PUT Content-Type, or `isNotFound`'s status check each fails at least one test. Rely on the orchestrator's RED evidence for the ordering.
- Security: there's no new input surface. The `/api/` path guard still applies to PUT and DELETE. Error messages stay fixed per status (NFR-005 test at :359). Callers own `encodeURIComponent` for `{id}` (plan), and later tasks need to check it.
- Carry-forward: T-17/T-20/T-12 should tag their page tests with the AC they actually exercise. AC-044 has no client-level tag here, and that's fine because T-17 owns it.
