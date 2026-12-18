import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { startPilotageSync } from '@/features/pilotage/sync'
import { useAuthStore, useIsAuthenticated } from '@/stores/authStore'
import type { ApiError } from '@/lib/apiError'
import { storeLoginNotice } from '@/lib/loginNotice'
import { getCurrentUser, login, logout } from './api'
import type { LoginCredentials, LoginResult } from './types'

export const authKeys = {
  me: ['auth', 'me'] as const,
}

export function invalidateCurrentUser(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: authKeys.me })
}

export function useLogin() {
  const openSession = useAuthStore((state) => state.openSession)
  const queryClient = useQueryClient()

  return useMutation<LoginResult, ApiError, LoginCredentials>({
    mutationFn: login,
    meta: { successMessage: false },
    onSuccess: async (response) => {
      // Les requêtes d’un compte précédent ne doivent pas réapparaître lors d’un changement de compte.
      await queryClient.cancelQueries()
      queryClient.removeQueries()
      openSession(response)
    },
  })
}

export function useLogout() {
  const closeSession = useAuthStore((state) => state.closeSession)
  const queryClient = useQueryClient()

  return useMutation<void, ApiError, void>({
    mutationFn: logout,
    meta: { successMessage: false },
    onSettled: () => {
      closeSession()
      queryClient.clear()
    },
  })
}

export function useSyncCurrentUser() {
  const isAuthenticated = useIsAuthenticated()
  const userId = useAuthStore((state) => state.user?.compte.idCompte ?? null)
  const closeSession = useAuthStore((state) => state.closeSession)
  const setUser = useAuthStore((state) => state.setUser)

  const query = useQuery({
    queryKey: authKeys.me,
    queryFn: getCurrentUser,
    enabled: isAuthenticated,
    staleTime: 15 * 1000,
    refetchOnWindowFocus: true,
  })

  useEffect(() => {
    if (!query.data) return
    if (query.data.compte.statut !== 'actif') {
      storeLoginNotice(
        query.data.compte.statut === 'suspendu'
          ? 'Votre compte est suspendu. Contactez l’administrateur pour rétablir l’accès.'
          : 'Votre compte est désactivé. Contactez l’administrateur pour rétablir l’accès.',
      )
      closeSession()
      return
    }
    setUser(query.data)
  }, [closeSession, query.data, setUser])

  useEffect(() => {
    if (!isAuthenticated || !userId) return
    return startPilotageSync(userId)
  }, [isAuthenticated, userId])

  return query
}
