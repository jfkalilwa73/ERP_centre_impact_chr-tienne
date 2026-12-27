import axios from 'axios'
import { useAuthStore } from '@/stores/authStore'
import { toApiError } from './apiError'
import { storeLoginNotice } from './loginNotice'

const LOGIN_PATH = '/auth/login'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  // FormData : laisser le navigateur poser multipart + boundary
  // (sinon le Content-Type JSON par défaut fait échouer l'upload photo).
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    const headers = config.headers as { delete?: (name: string) => void } & Record<string, unknown>
    if (typeof headers.delete === 'function') {
      headers.delete('Content-Type')
    } else {
      delete headers['Content-Type']
    }
  }

  const token = useAuthStore.getState().accessToken
  const legacyBearerMockEnabled =
    import.meta.env.MODE === 'test' ||
    (import.meta.env.VITE_USE_MOCKS === 'true' && import.meta.env.VITE_APP_ENV !== 'production')

  if (legacyBearerMockEnabled && token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    const apiError = toApiError(error)
    const isLoginAttempt = axios.isAxiosError(error) && error.config?.url === LOGIN_PATH

    const accountAccessRevoked =
      apiError.code === 'ACCOUNT_SUSPENDED' || apiError.code === 'ACCOUNT_DISABLED'

    if ((apiError.status === 401 && !isLoginAttempt) || accountAccessRevoked) {
      if (accountAccessRevoked && !isLoginAttempt) {
        storeLoginNotice(apiError.message)
      }
      useAuthStore.getState().closeSession()
    }

    return Promise.reject(apiError)
  },
)
