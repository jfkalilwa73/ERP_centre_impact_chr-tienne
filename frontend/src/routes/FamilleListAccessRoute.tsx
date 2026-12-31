import { Navigate, Outlet } from 'react-router-dom'
import { ChargementCentre } from '@/components/ui/Chargement'
import { canSeeAllUnits } from '@/features/auth/orgRoles'
import { canAccessFamilleUnit } from '@/features/familles/roles'
import { usePersonneFamilles } from '@/features/personnes/hooks'
import { PERMISSIONS } from '@/lib/permissions'
import { ForbiddenPage } from '@/pages/ForbiddenPage'
import { useCurrentUser } from '@/stores/authStore'

/** La liste des familles est réservée aux profils larges et à qui peut en créer.
 * Un responsable de famille n'a besoin que de la fiche de sa famille : il y est redirigé. */
export function FamilleListAccessRoute() {
  const user = useCurrentUser()
  const permissions = user?.permissions ?? []
  const canViewAllFamilies =
    canSeeAllUnits(user) || permissions.includes(PERMISSIONS.FAMILLES_CREATE)
  const affectationsQuery = usePersonneFamilles(user?.personne.idPersonne)

  if (!canViewAllFamilies && affectationsQuery.isLoading) {
    return <ChargementCentre label="Vérification de l’accès aux familles…" page />
  }

  const ledFamily = (affectationsQuery.data ?? []).find(
    (affectation) => affectation.actif && canAccessFamilleUnit(affectation.fonction),
  )

  if (!canViewAllFamilies) {
    if (!ledFamily) return <ForbiddenPage />
    return <Navigate to={`/familles/${ledFamily.idFamille}`} replace />
  }

  return <Outlet />
}
