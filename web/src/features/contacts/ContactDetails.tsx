import type { Contact } from '../../api/types'
import styles from './ContactDetailPage.module.css'

const NOT_SET = 'Not set'

const FIELDS: { label: string; value: (c: Contact) => string | null }[] = [
  { label: 'First name', value: (c) => c.firstName },
  { label: 'Last name', value: (c) => c.lastName },
  { label: 'Email', value: (c) => c.email },
  { label: 'Phone', value: (c) => c.phone },
  { label: 'Company', value: (c) => c.company },
  { label: 'Notes', value: (c) => c.notes },
]

export function ContactDetails({ contact }: { contact: Contact }) {
  return (
    <dl className={styles.details}>
      {FIELDS.flatMap(({ label, value }) => [
        <dt key={`${label}-term`}>
          {label}
        </dt>,
        <dd key={`${label}-value`}>{value(contact) ?? NOT_SET}</dd>,
      ])}
    </dl>
  )
}
