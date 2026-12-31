import axios from 'axios'
import { api } from '@/lib/apiClient'
import { ApiError } from '@/lib/apiError'
import type { CurrentUser, LoginResponse } from '@/types'
import { currentUserFromSession, type SessionPayload } from './sessionUser'
import type { LoginCredentials, LoginResult } from './types'

function csrfCookieUrl(): string {
  const base = import.meta.env.VITE_API_URL ?? ''
  if (base.startsWith('http')) {
    return `${new URL(base).origin}/sanctum/csrf-cookie`
  }
  return '/sanctum/csrf-cookie'
}

export async function ensureCsrfCookie(): Promise<void> {
  if (import.meta.env.MODE === 'test') return
  await axios.get(csrfCookieUrl(), {
    withCredentials: true,
    withXSRFToken: true,
  })
}

type LegacyTokenLoginResponse = LoginResult & {
  accessToken: string
}

function isLegacyTokenLoginResponse(body: unknown): body is LegacyTokenLoginResponse {
  return Boolean(
    body &&
      typeof body === 'object' &&
      'utilisateur' in body &&
      'accessToken' in body &&
      typeof body.accessToken === 'string',
  )
}

function isCurrentUser(body: unknown): body is CurrentUser {
  return Boolean(
    body && typeof body === 'object' && 'compte' in body && 'personne' in body && 'permissions' in body,
  )
}

function isSessionLoginResponse(body: unknown): body is LoginResponse {
  return Boolean(
    body &&
      typeof body === 'object' &&
      'data' in body &&
      body.data &&
      typeof body.data === 'object' &&
      'compte' in body.data &&
      'personne' in body.data,
  )
}

export async function login(payload: LoginCredentials): Promise<LoginResult> {
  await ensureCsrfCookie()
  const { data } = await api.post<LoginResponse | LegacyTokenLoginResponse>('/auth/login', {
    email: payload.email,
    password: payload.motDePasse,
    ...(payload.codeTotp ? { codeTotp: payload.codeTotp } : {}),
  })
  let response: LoginResult

  if (isLegacyTokenLoginResponse(data)) {
    response = data
  } else if (isSessionLoginResponse(data)) {
    response = { utilisateur: currentUserFromSession(data.data as SessionPayload) }
  } else {
    throw new ApiError({
      status: 502,
      code: 'INVALID_AUTH_RESPONSE',
      message: 'Le serveur a renvoyé une réponse de connexion inattendue.',
    })
  }

  const statut = response.utilisateur.compte.statut

  if (statut !== 'actif') {
    // Défense UX si l’API renvoie malgré tout une session pour un compte bloqué.
    // La vérification et le refus de connexion doivent aussi être faits par le backend.
    try {
      await logout()
    } catch {
      // Afficher le statut du compte même si l’invalidation de session échoue.
    }

    const suspendu = statut === 'suspendu'
    throw new ApiError({
      status: 403,
      code: suspendu ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_DISABLED',
      message: suspendu
        ? 'Votre compte est suspendu. Contactez l’administrateur pour rétablir l’accès.'
        : 'Votre compte est désactivé. Contactez l’administrateur pour rétablir l’accès.',
    })
  }

  return response
}

export async function getCurrentUser(): Promise<CurrentUser> {
  const { data } = await api.get<CurrentUser | { data: SessionPayload }>('/auth/me')
  if (isCurrentUser(data)) return data
  return currentUserFromSession(data.data)
}

export async function logout(): Promise<void> {
  await ensureCsrfCookie()
  await api.post('/auth/logout')
}
