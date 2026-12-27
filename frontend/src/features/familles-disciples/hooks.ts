import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ApiError } from '@/lib/apiError'
import {
  assignPersonneFamilleDisciple,
  listFamillesDiscipleResponsable,
  listFamillesDisciples,
  listPersonneFamillesDisciples,
  unassignPersonneFamilleDisciple,
  type AffectationFamilleDisciple,
  type AffectationFamilleDiscipleCreate,
} from './api'

export const familleDiscipleKeys = {
  all: ['familles-disciples'] as const,
  list: () => [...familleDiscipleKeys.all, 'list'] as const,
  affectations: (personneId: string) =>
    [...familleDiscipleKeys.all, 'affectations', personneId] as const,
}

export function canAccessFamilleDisciple(fonction?: string | null) {
  const value = (fonction ?? '').trim().toLowerCase()
  return value.includes('responsable') || value.includes('chef') || value.includes('superviseur')
}

export function useFamillesDisciples(enabled = true) {
  return useQuery({
    queryKey: familleDiscipleKeys.list(),
    queryFn: listFamillesDisciples,
    enabled,
  })
}

export function useFamillesDiscipleResponsable(personneId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['famille-disciple-responsable', personneId ?? ''],
    queryFn: () => listFamillesDiscipleResponsable(personneId!),
    enabled: Boolean(personneId) && enabled,
    staleTime: 30_000,
  })
}

export function usePersonneFamillesDisciples(personneId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: familleDiscipleKeys.affectations(personneId ?? ''),
    queryFn: () => listPersonneFamillesDisciples(personneId!),
    enabled: Boolean(personneId) && enabled,
  })
}

function invalidateAffectations(
  queryClient: ReturnType<typeof useQueryClient>,
  personneId: string,
) {
  void queryClient.invalidateQueries({ queryKey: familleDiscipleKeys.affectations(personneId) })
  void queryClient.invalidateQueries({ queryKey: ['personnes'] })
}

export function useAssignPersonneFamilleDisciple(showSuccessMessage = true) {
  const queryClient = useQueryClient()

  return useMutation<
    AffectationFamilleDisciple,
    ApiError,
    { personneId: string; payload: AffectationFamilleDiscipleCreate }
  >({
    mutationFn: ({ personneId, payload }) => assignPersonneFamilleDisciple(personneId, payload),
    meta: showSuccessMessage ? undefined : { successMessage: false },
    onSuccess: (_data, variables) => invalidateAffectations(queryClient, variables.personneId),
  })
}

export function useUnassignPersonneFamilleDisciple(showSuccessMessage = true) {
  const queryClient = useQueryClient()

  return useMutation<void, ApiError, { personneId: string; familleDiscipleId: string }>({
    mutationFn: ({ personneId, familleDiscipleId }) =>
      unassignPersonneFamilleDisciple(personneId, familleDiscipleId),
    meta: showSuccessMessage ? undefined : { successMessage: false },
    onSuccess: (_data, variables) => invalidateAffectations(queryClient, variables.personneId),
  })
}
