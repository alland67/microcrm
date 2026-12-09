import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { noticeState } from './notice'

/** Shows a notice without leaving the page: a replace navigation to the current address, which gets a new `location.key`. */
export function useNoticeHere(): (text: string) => void {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  return useCallback(
    (text: string) => navigate({ pathname, search }, { replace: true, state: noticeState(text) }),
    [navigate, pathname, search],
  )
}
