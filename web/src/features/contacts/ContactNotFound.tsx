import { Link } from 'react-router'

export function ContactNotFound() {
  return (
    <>
      <h1>Contact not found</h1>
      <Link to="/contacts">Go to contacts</Link>
    </>
  )
}
