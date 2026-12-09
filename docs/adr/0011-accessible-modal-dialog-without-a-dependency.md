# ADR-0011: Accessible modal dialog without a dependency

**Status:** Accepted (2026-12-07, with the spec 005 plan)
**Date:** 2026-12-07
**Spec:** specs/005-web-contact-detail-edit-delete

## Context
Spec 005 deletes a contact only after an accessible confirmation (U3): a modal dialog with role `dialog`, the accessible name `Delete "{display name}"?`, focus on Cancel when it opens, Escape to close (except while the delete is in progress), focus back on "Delete contact" when it closes (AC-055 to AC-060). NFR-007 requires real modality: while it's open, Tab and Shift+Tab stay inside it and the rest of the page can't be reached or activated. Spec 006 will need the same for deleting a to-do.

Forces:
- **Testability.** Component tests run in jsdom 29 (NFR-001). Checked on 2026-12-07: jsdom 29.1.1's `HTMLDialogElement` is an empty class, with no `showModal()`, `close()`, `cancel` event, or top layer, and jsdom doesn't implement `inert`. Calling `showModal()` in a test throws.
- **Constitution §5:** a new dependency needs a plan entry and an ADR with a reason. The stack has no UI component library (ADR-0002, plain CSS modules).
- **Behavior to pin:** Escape must be ignorable while busy. With a native modal `<dialog>`, that means calling `preventDefault()` on `cancel`, which browsers may override with their close-watcher rules when Escape is pressed repeatedly.

## Options considered
1. **Native `<dialog>` with `showModal()`.** Pros: the browser provides the top layer, an inert background, and Escape handling. Cons: unusable in jsdom without a test-only shim of `showModal`/`close`, which would make tests exercise the shim, not the behavior. Focus wrap, Escape blocking while busy, and modality couldn't be tested in components at all. Browser rules for cancelling `cancel` vary.
2. **A library** (for example Radix Dialog, React Aria's `useDialog`/`FocusScope`, `focus-trap-react`). Pros: well tested, handles edge cases. Cons: a new runtime dependency (and transitive ones) for one dialog; some bring their own styling or portal model; still needs jsdom-compatible behavior for tests. Out of proportion for the app's size.
3. **Hand-rolled `ModalDialog` component** (chosen). A `div` with `role="dialog"`, `aria-modal="true"`, `aria-labelledby` and `aria-describedby`, rendered with `createPortal` into `document.body`. While open:
   - every other child of `document.body` gets the `inert` attribute (each one's previous value restored on close);
   - a `keydown` listener on `document` handles Escape (calls `onDismiss` unless `dismissible` is false) and wraps Tab/Shift+Tab between the dialog's first and last enabled focusable elements with `preventDefault()`;
   - focus moves to a caller-given element on open and returns to the previously focused element on close.
   Pros: no dependency; every behavior except real-browser `inert` is testable with user-event in jsdom (focus, wrap, Escape, `[inert]` on the background); one small component reusable by spec 006. Cons: we own the edge cases (nested dialogs, focusable elements added while open, mouse clicks in non-`inert`-supporting browsers). All current target browsers support `inert`.

## Decision
We will use a hand-rolled `ModalDialog` (`web/src/components/ModalDialog.tsx`) as described in option 3, with no new dependency. Only one dialog may be open at a time. Its jsdom-testable behavior is covered by component tests. The owner checks real-browser modality (mouse, keyboard, screen reader) manually as part of spec 005 NFR-008.

## Consequences
- Easier: no dependency to vet or upgrade; tests cover focus, wrap, Escape, and background inertness.
- Harder: we maintain focus-trap logic. If a later spec needs nested dialogs, complex focus content, or many dialogs, revisit this ADR (a library such as React Aria becomes worth its cost).
- jsdom doesn't enforce `inert`, so tests assert the attribute, not its effect. The manual check covers the effect.
- If jsdom later implements `showModal()` and `inert`, the native `<dialog>` option can be reconsidered.

## As built (spec 005, 2026-12-08)
The status stays Accepted. The implementation (`web/src/components/ModalDialog.tsx`, used by `DeleteContactDialog`) matches option 3, with these details found while building:
- **Open and restore run in a `useLayoutEffect`.** The cleanup removes `inert` from the other `document.body` children (restoring each one's previous value) and refocuses the opener *before* React commits the next page. With a passive effect, the "deleted" notice inserted by the navigation that unmounts the dialog landed in the Notifications region while `#root` was still `inert`, that is, inside an inert live region (T-20).
- **The dialog container is focusable (`tabIndex={-1}`).** While the delete is pending both buttons are disabled and focus drops to `body`; when Tab then finds no enabled control, the listener keeps focus on the container instead of leaving the dialog.
- **Tab from outside the dialog is pulled in.** If focus is outside the dialog when Tab or Shift+Tab is pressed (for example after it fell to `body`), the listener moves it to the first or last enabled control.
- **Known limit:** the focusable selector (`button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])`, minus `:disabled`) does not exclude hidden elements. That is fine for the delete dialog; check it before spec 006 reuses `ModalDialog` with richer content.
- Real-browser behavior (mouse, screen reader, scrolling behind the overlay) is the owner's NFR-008 step 7, still pending.
