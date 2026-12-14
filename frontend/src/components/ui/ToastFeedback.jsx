import { useEffect } from 'react'
import { toast } from './toast'

export function ToastFeedback({ success, error }) {
  useEffect(() => {
    if (success) toast.success(success)
  }, [success])

  useEffect(() => {
    if (error) toast.error(error)
  }, [error])

  return null
}
