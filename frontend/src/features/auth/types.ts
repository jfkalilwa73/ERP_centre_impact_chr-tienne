import type { CurrentUser } from '@/types'

export type LoginCredentials = {
  email: string
  motDePasse: string
  codeTotp?: string
}

export type LoginResult = {
  utilisateur: CurrentUser
  accessToken?: string | null
  refreshToken?: string
  tokenType?: string
  accessTokenExpiresIn?: number
  refreshTokenExpiresIn?: number
}
