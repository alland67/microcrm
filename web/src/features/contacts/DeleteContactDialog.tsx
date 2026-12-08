import { useRef } from 'react'
import { ModalDialog } from '../../components/ModalDialog'
import type { Contact } from '../../api/types'
import { contactDisplayName } from './contactName'

type DeleteContactDialogProps = { contact: Contact; onClose: () => void }

export const DELETE_CONTACT_WARNING =
  'Their to-dos will be kept but will no longer be linked to a contact.'

export function DeleteContactDialog({ contact, onClose }: DeleteContactDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)

  return (
    <ModalDialog
      title={`Delete "${contactDisplayName(contact)}"?`}
      description={DELETE_CONTACT_WARNING}
      dismissible
      onDismiss={onClose}
      initialFocusRef={cancelRef}
    >
      <button type="button" ref={cancelRef} onClick={onClose}>
        Cancel
      </button>
      <button type="button">Delete</button>
    </ModalDialog>
  )
}
