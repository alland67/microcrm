export function todoCountText(shown: number, totalCount: number): string {
  if (totalCount > shown) return `Showing ${shown} of ${totalCount} to-dos.`
  return totalCount === 1 ? '1 to-do' : `${totalCount} to-dos`
}

// The due date is a 'YYYY-MM-DD' string; it is never passed to Date (ADR-0007).
export function dueText(dueDate: string | null): string | null {
  return dueDate === null ? null : `Due ${dueDate}`
}

export function todoAddedNotice(title: string): string {
  return `To-do "${title}" added.`
}
