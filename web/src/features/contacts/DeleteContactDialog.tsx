import { useRef } from 'react'
import { useNavigate } from 'react-router'
import { ErrorAlert } from '../../components/ErrorAlert'
import { ModalDialog } from '../../components/ModalDialog'
import type { Contact } from '../../api/types'
import { noticeState } from '../../lib/notice'
import { contactDisplayName } from './contactName'
import { deletedNotice } from './contactNotices'
import { useDeleteContact } from './useContacts'

type DeleteContactDialogProps = { contact: Contact; onClose: () => void }

export const DELETE_CONTACT_WARNING =
  'Their to-dos will be kept but will no longer be linked to a contact.'

export const DELETE_CONTACT_FAILED = "The contact couldn't be deleted. Try again."

export function DeleteContactDialog({ contact, onClose }: DeleteContactDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const navigate = useNavigate()
  const name = contactDisplayName(contact)
  const deleteContact = useDeleteContact(contact.id, () =>
    navigate('/contacts', { replace: true, state: noticeState(deletedNotice(name)) }),
  )
  const busy = deleteContact.isPending

  return (
    <ModalDialog
      title={`Delete "${name}"?`}
      description={DELETE_CONTACT_WARNING}
      dismissible={!busy}
      onDismiss={onClose}
      initialFocusRef={cancelRef}
    >
      {deleteContact.isError && <ErrorAlert>{DELETE_CONTACT_FAILED}</ErrorAlert>}
      <button type="button" ref={cancelRef} onClick={onClose} disabled={busy}>
        Cancel
      </button>
      <button type="button" onClick={() => deleteContact.mutate()} disabled={busy}>
        {busy ? 'Deleting…' : 'Delete'}
      </button>
    </ModalDialog>
  )
}
