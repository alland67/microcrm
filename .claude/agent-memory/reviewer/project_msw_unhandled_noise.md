---
name: msw-unhandled-noise
description: In MicroCRM web tests, MSW onUnhandledRequest 'error' only logs and rejects fetch; tests still pass, so grep verbose output for "without a matching request handler"
metadata:
  type: project
---

`web/src/test/setup.ts` uses `onUnhandledRequest: 'error'`. In MSW 2.15 that logs to stderr and makes the `fetch` reject with a network TypeError. It does NOT fail the test. TanStack Query swallows the rejection into an error state.

Seen in 005 T-15. Since T-07, create navigates to the new contact's detail page, so 5 spec 004 create tests GET `/api/contacts/…ffff` with no handler. The fix is setup only: `serveContact(aContact({ id: NEW_ID }))` in `renderCreatePage`. Editing a spec 004 file needs owner approval.

**Why:** stray requests hide behind green suites. The "SHALL NOT send" checks rely on `recordRequests`, not on MSW failing.

**How to apply:** when a task adds navigation or a new fetch after a mutation, run the touched test files with `--reporter=verbose 2>&1 | grep -c "without a matching"`. Count the affected tests yourself; the orchestrator's count may be incomplete.
