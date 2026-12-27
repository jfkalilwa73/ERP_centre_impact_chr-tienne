import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  canAccessDepartementUnit,
  isLeadershipRole,
  isSupervisionRole,
} from '@/features/departements/roles'
import {
  canAccessFamilleUnitAsLeader,
  isLeadershipRole as isFamilleLeadership,
  isSupervisionRole as isFamilleSupervision,
} from '@/features/familles/roles'
import { listFamillesDiscipleResponsable } from '@/features/familles-disciples/api'
import { usePersonneAffectations, usePersonneFamilles } from '@/features/personnes/hooks'
import { hasWideAccess } from '@/lib/permissions'
import { isPastoralRole } from './orgRoles'
import { useCurrentUser } from '@/stores/authStore'

/** Périmètre d'un chef ou d'un superviseur : uniquement les unités affectées.
 * Un pasteur ou un DGE a `membres.read` : il n'est pas enfermé dans une unité. */
export function useAccessScope() {
  const user = useCurrentUser()
  const permissions = user?.permissions ?? []
  const wide = isPastoralRole(user) || hasWideAccess(permissions)
  const departementsQuery = usePersonneAffectations(user?.personne.idPersonne)
  const famillesQuery = usePersonneFamilles(user?.personne.idPersonne)
  const familleDiscipleResponsableQuery = useQuery({
    queryKey: ['famille-disciple-responsable', user?.personne.idPersonne],
    queryFn: () => listFamillesDiscipleResponsable(user?.personne.idPersonne ?? ''),
    enabled: Boolean(user?.personne.idPersonne) && !wide,
    staleTime: 30_000,
  })

  const ledDepartementIds = useMemo(
    () =>
      (departementsQuery.data ?? [])
        .filter((affectation) => affectation.actif && canAccessDepartementUnit(affectation.fonction))
        .map((affectation) => affectation.idDepartement),
    [departementsQuery.data],
  )
  const chefDepartementIds = useMemo(
    () =>
      (departementsQuery.data ?? [])
        .filter((affectation) => affectation.actif && isLeadershipRole(affectation.fonction))
        .map((affectation) => affectation.idDepartement),
    [departementsQuery.data],
  )
  const superviseurDepartementIds = useMemo(
    () =>
      (departementsQuery.data ?? [])
        .filter((affectation) => affectation.actif && isSupervisionRole(affectation.fonction))
        .map((affectation) => affectation.idDepartement),
    [departementsQuery.data],
  )
  const ledFamilleIds = useMemo(
    () =>
      (famillesQuery.data ?? [])
        .filter((affectation) => affectation.actif && canAccessFamilleUnitAsLeader(affectation.fonction))
        .map((affectation) => affectation.idFamille),
    [famillesQuery.data],
  )
  const chefFamilleIds = useMemo(
    () =>
      (famillesQuery.data ?? [])
        .filter((affectation) => affectation.actif && isFamilleLeadership(affectation.fonction))
        .map((affectation) => affectation.idFamille),
    [famillesQuery.data],
  )
  const superviseurFamilleIds = useMemo(
    () =>
      (famillesQuery.data ?? [])
        .filter((affectation) => affectation.actif && isFamilleSupervision(affectation.fonction))
        .map((affectation) => affectation.idFamille),
    [famillesQuery.data],
  )
  const familleDiscipleResponsableIds = useMemo(
    () =>
      (familleDiscipleResponsableQuery.data ?? []).map(
        (famille) => famille.idFamilleDisciple,
      ),
    [familleDiscipleResponsableQuery.data],
  )

  const isSuperviseur = superviseurDepartementIds.length > 0
  const isSuperviseurFamille = superviseurFamilleIds.length > 0
  const isResponsableFamilleDisciple = familleDiscipleResponsableIds.length > 0
  const isScoped = Boolean(user) && !wide
  const homePath = isResponsableFamilleDisciple
    ? familleDiscipleResponsableIds.length === 1
      ? `/familles-disciples/${familleDiscipleResponsableIds[0]}`
      : '/familles-disciples'
    : isSuperviseur
      ? '/departements'
      : !isScoped && isSuperviseurFamille
        ? '/familles'
        : chefDepartementIds[0]
          ? `/departements/${chefDepartementIds[0]}`
          : ledDepartementIds[0]
            ? `/departements/${ledDepartementIds[0]}`
            : superviseurFamilleIds[0]
              ? `/familles/${superviseurFamilleIds[0]}`
              : chefFamilleIds[0]
                ? `/familles/${chefFamilleIds[0]}`
                : ledFamilleIds[0]
                  ? `/familles/${ledFamilleIds[0]}`
                  : '/'

  return {
    isScoped,
    isSuperviseur,
    isSuperviseurFamille,
    isResponsableFamilleDisciple,
    isLoading: Boolean(user) && (departementsQuery.isLoading || famillesQuery.isLoading || familleDiscipleResponsableQuery.isLoading),
    homePath,
    ledDepartementIds,
    chefDepartementIds,
    superviseurDepartementIds,
    ledFamilleIds,
    chefFamilleIds,
    superviseurFamilleIds,
    familleDiscipleResponsableIds,
  }
}
