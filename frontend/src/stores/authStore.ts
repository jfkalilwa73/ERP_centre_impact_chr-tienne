import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { hasEffectivePermission } from '@/features/auth/orgRoles'
import type { CurrentUser } from '@/types'
import type { LoginResult } from '@/features/auth/types'

type SessionProfil = {
  id: number
  name: string
  email: string
  statut: string
  permissions?: string[]
}

type AuthState = {
  authenticated: boolean
  accessToken: string | null
  profil: SessionProfil | null
  user: CurrentUser | null
  openSession: (response: LoginResult) => void
  setUser: (user: CurrentUser) => void
  closeSession: () => void
}

const emptySession = {
  authenticated: false,
  accessToken: null,
  profil: null,
  user: null,
}

function profilFromUser(user: CurrentUser): SessionProfil {
  const prenom = user.personne.prenom?.trim() ?? ''
  const nom = user.personne.nom?.trim() ?? ''
  return {
    id: Number(user.compte.idCompte) || 0,
    name: `${prenom} ${nom}`.trim() || user.compte.email,
    email: user.compte.email,
    statut: user.compte.statut,
    permissions: [...user.permissions],
  }
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      ...emptySession,

      openSession: (response) =>
        set({
          authenticated: true,
          accessToken: response.accessToken || null,
          user: response.utilisateur,
          profil: profilFromUser(response.utilisateur),
        }),

      setUser: (user) =>
        set((state) => ({
          user,
          authenticated: true,
          profil: state.profil
            ? {
                ...state.profil,
                email: user.compte.email,
                statut: user.compte.statut,
                permissions: [...user.permissions],
                name: profilFromUser(user).name,
              }
            : profilFromUser(user),
        })),

      closeSession: () => set(emptySession),
    }),
    {
      name: 'erp-eglise-auth',
      storage: createJSONStorage(() => sessionStorage),
      skipHydration: import.meta.env.MODE === 'test',
      partialize: (state) => ({
        authenticated: state.authenticated,
        // Le profil est conservé pour éviter un écran 403 le temps que /auth/me réponde ;
        // les permissions sont de toute façon rechargées à chaque appel.
        user: state.user,
        profil: state.profil,
      }),
    },
  ),
)

export function hasValidSession(state: Pick<AuthState, 'authenticated'>): boolean {
  return state.authenticated
}

export const useIsAuthenticated = () => useAuthStore(hasValidSession)

export const useCurrentUser = () => useAuthStore((state) => state.user)

export const useSessionProfil = () => useAuthStore((state) => state.profil)

export function useHasPermission(code: string): boolean {
  return useAuthStore((state) => {
    const fromUser = state.user?.permissions
    const fallback = fromUser && fromUser.length > 0 ? fromUser : state.profil?.permissions ?? []
    return hasEffectivePermission(state.user, code, fallback)
  })
}
