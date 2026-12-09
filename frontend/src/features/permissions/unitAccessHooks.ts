import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ApiError } from '@/lib/apiError'
import {
  deletePersonneUnitPageRule,
  listPersonneUnitPageRules,
  savePersonneUnitPageRule,
  type UnitPageAccessPayload,
} from './unitAccessApi'
import type { UnitAccessKind } from '@/features/auth/unitPageAccess'

export const unitPageAccessKeys = {
  all: ['unit-page-access'] as const,
  personne: (personneId: string) => [...unitPageAccessKeys.all, personneId] as const,
}

export function usePersonneUnitPageRules(personneId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: unitPageAccessKeys.personne(personneId ?? ''),
    queryFn: () => listPersonneUnitPageRules(personneId!),
    enabled: Boolean(personneId) && enabled,
  })
}

function invalidateUnitPageAccess(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: unitPageAccessKeys.all })
}

export function useSavePersonneUnitPageRule() {
  const queryClient = useQueryClient()
  return useMutation<
    Awaited<ReturnType<typeof savePersonneUnitPageRule>>,
    ApiError,
    {
      personneId: string
      typeUnite: UnitAccessKind
      uniteId: string
      payload: UnitPageAccessPayload
    }
  >({
    mutationFn: ({ personneId, typeUnite, uniteId, payload }) =>
      savePersonneUnitPageRule(personneId, typeUnite, uniteId, payload),
    onSuccess: () => invalidateUnitPageAccess(queryClient),
  })
}

export function useDeletePersonneUnitPageRule() {
  const queryClient = useQueryClient()
  return useMutation<void, ApiError, { personneId: string; typeUnite: UnitAccessKind; uniteId: string }>({
    mutationFn: ({ personneId, typeUnite, uniteId }) =>
      deletePersonneUnitPageRule(personneId, typeUnite, uniteId),
    onSuccess: () => invalidateUnitPageAccess(queryClient),
  })
}
