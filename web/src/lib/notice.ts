export type NoticeState = { notice: string }

export function noticeState(text: string): NoticeState {
  return { notice: text }
}

/** `location.state` is `unknown`; only a non-empty string `notice` property counts. */
export function readNotice(state: unknown): string | null {
  if (typeof state === 'object' && state !== null && 'notice' in state) {
    const { notice } = state
    return typeof notice === 'string' && notice !== '' ? notice : null
  }
  return null
}
