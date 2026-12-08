---
name: route-id-vs-api-id
description: MicroCRM web cache keys use the route :id string; passing contact.data.id (canonical lowercase GUID) for invalidation misses on uppercase/N/braced URLs
metadata:
  type: project
---

The API's `{id:guid}` route constraint uses `Guid.TryParse`, so `/api/contacts/<UPPER>` (or N/B/P format) loads the contact. The response `id` is canonical lowercase. Web hooks key queries by the **route** `id` string (`todoKeys.byContact(id)`). A component that builds cache keys from `contact.data.id` will silently miss invalidations on such URLs. The POST body `contactId` is fine either way, because the backend TryParses it.

Seen in 005 T-10 (2026-12-07): `ContactTodosSection contactId={contact.data.id}`, an unread prop. Rated Should-fix (pass the route `id`). The T-08 review had already asked for the route id.

**Why:** a mismatch like this breaks AC-026-style "new item appears", and default tests (lowercase fixture ids) never catch it.

**How to apply:** whenever a prop or hook argument feeds `invalidateQueries`/`setQueryData`, trace it back to the same string that the `useQuery` key used. Suggest a test with an uppercased GUID route. Related: [[render-rule-predicates]], [[tanstack-pending-reset]].

Fixture GUIDs from `aContact()`/`aTodo()` are digits only, so upper and lower case are the same string. A route-id test needs a custom id that contains letters (as in the T-11 add test, `0190a1b2-…-abcdef012345`). In T-13 (2026-12-08), keying `setQueryData` by `updated.contactId` survived every test for this reason.

Third occurrence (T-20, 2026-12-08): `DeleteContactDialog` passed `contact.id` to `useDeleteContact`, which keyed `removeQueries` with it. On an uppercase URL, the deleted contact's detail and to-dos stayed cached (scratch probe with a letter GUID). The plan had said `removeQueries(contactKeys.all)`, which doesn't depend on the key. Implementers narrow broad plan removals to per-id keys, so check where that id comes from.
