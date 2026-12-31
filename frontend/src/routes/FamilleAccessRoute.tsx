import { Outlet, useParams } from 'react-router-dom'
import { ChargementCentre } from '@/components/ui/Chargement'
import { canSeeAllUnits, isMembreDge, isPastoralRole } from '@/features/auth/orgRoles'
import { canAccessFamilleUnitAsLeader } from '@/features/familles/roles'
import { usePersonneFamilles } from '@/features/personnes/hooks'
import { PERMISSIONS } from '@/lib/permissions'
import { ForbiddenPage } from '@/pages/ForbiddenPage'
import { useCurrentUser, useHasPermission } from '@/stores/authStore'

/** Interface détaillée d'une famille : DGE / admin, ou responsable de la famille. */
export function FamilleAccessRoute() {
  const { familleId } = useParams<{ familleId: string }>()
  const user = useCurrentUser()
  const pastoralRole = isPastoralRole(user)
  const canUpdate = useHasPermission(PERMISSIONS.FAMILLES_UPDATE)
  const canCreate = useHasPermission(PERMISSIONS.FAMILLES_CREATE)
  const canView = canSeeAllUnits(user) || canUpdate || canCreate
  const affectationsQuery = usePersonneFamilles(user?.personne.idPersonne)

  if (pastoralRole || isMembreDge(user)) return <ForbiddenPage />

  if (!canView && affectationsQuery.isLoading) {
    return <ChargementCentre label="Vérification de l'accès…" page />
  }

  const leadsThisFamily = (affectationsQuery.data ?? []).some(
    (affectation) =>
      affectation.idFamille === familleId &&
      affectation.actif &&
      canAccessFamilleUnitAsLeader(affectation.fonction),
  )

  if (!canView && !leadsThisFamily) return <ForbiddenPage />

  return <Outlet />
}
