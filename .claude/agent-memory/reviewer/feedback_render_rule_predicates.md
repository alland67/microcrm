---
name: render-rule-predicates
description: In MicroCRM web pages, compare each rendering branch's predicate to the plan's "Rendering rules" literally (isError vs !data); refetch-failure-with-data states are usually untested
metadata:
  type: project
---

In 005 T-05 the implementer wrote the detail page's error branch as `if (!contact.data)` where the plan said `contact.isError`. Every test still passed because none covered a loaded contact whose background refetch fails. TanStack keeps `data` after a failed refetch, and `refetchOnWindowFocus` is on by default, so the page went on showing stale details, against AC-009's "SHALL NOT show contact details". The same branch also fired for a paused offline query that had not failed. I rated it Blocking (test-writer adds a refetch-fails test, implementer switches to `isError`).

**Why:** plans here pick "error wins over data" on purpose (list, detail). Only edit forms get a keep-what-was-loaded exception (AC-049). Substituting a data-presence check changes behavior in states the tests don't reach.

**How to apply:** for each page/section task, line up the code's if-chain with the plan's numbered rules and check every predicate. Ask whether a test covers "loaded, then refetch fails" (invalidate via the `queryClient` from `renderWithProviders`). Related: [[spec-test-edit-whitelist]], [[test-driven-aria-attributes]].

Second occurrence, the reverse case (T-16, 2026-12-08): the edit page reused the detail page's error-first helper (`contactLoadState`). The plan's edit rules are **data first**. A refetch that failed (500/404) after the owner typed unmounted the form and lost the input (AC-049). The tests covered only a refetch that succeeded. Probe: load the page, type, `invalidateQueries` with the GET answering 500 or 404, then check the typed value. Watch for shared load-state helpers applied to pages whose rules differ.
