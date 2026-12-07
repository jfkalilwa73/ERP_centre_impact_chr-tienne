const LOGIN_NOTICE_KEY = 'erp-eglise-login-notice'

export function storeLoginNotice(message: string): void {
  if (typeof window === 'undefined') return

  try {
    window.sessionStorage.setItem(LOGIN_NOTICE_KEY, message)
  } catch {
    // La redirection reste possible même si le stockage du navigateur est bloqué.
  }
}

export function readLoginNotice(): string | null {
  if (typeof window === 'undefined') return null

  try {
    return window.sessionStorage.getItem(LOGIN_NOTICE_KEY)
  } catch {
    return null
  }
}

export function clearLoginNotice(): void {
  if (typeof window === 'undefined') return

  try {
    window.sessionStorage.removeItem(LOGIN_NOTICE_KEY)
  } catch {
    // Le message sera simplement relu lors d'une prochaine visite.
  }
}
