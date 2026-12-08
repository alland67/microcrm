export function createdNotice(displayName: string): string {
  return `Contact "${displayName}" created.`
}

export function updatedNotice(displayName: string): string {
  return `Contact "${displayName}" updated.`
}

export function deletedNotice(displayName: string): string {
  return `Contact "${displayName}" deleted.`
}
