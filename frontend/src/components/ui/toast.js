const listeners = new Set()

function publishToast(type, message, title) {
  const toast = {
    id: `${Date.now()}-${Math.random()}`,
    type,
    title,
    message,
  }
  listeners.forEach((listener) => listener(toast))
}

export const toast = {
  success: (message, title = 'Success!') => publishToast('success', message, title),
  error: (message, title = 'Error!') => publishToast('error', message, title),
  warning: (message, title = 'Warning') => publishToast('warning', message, title),
  info: (message, title = 'Info') => publishToast('info', message, title),
}

export function subscribeToToasts(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
