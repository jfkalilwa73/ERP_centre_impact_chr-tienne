import { Outlet } from 'react-router-dom'
import { ChargementCentre } from '@/components/ui/Chargement'
import { isPastoralRole } from '@/features/auth/orgRoles'
import { usePersonneFamillesDisciples, canAccessFamilleDisciple } from '@/features/familles-disciples/hooks'
import { listFamillesDiscipleResponsable } from '@/features/familles-disciples/api'
import { PERMISSIONS } from '@/lib/permissions'
import { ForbiddenPage } from '@/pages/ForbiddenPage'
import { useCurrentUser } from '@/stores/authStore'
import { useQuery } from '@tanstack/react-query'

/** La liste des familles de disciples est réservée aux personnes qui pilotent au moins une famille, ou aux profils larges. */
export function FamillesDisciplesListAccessRoute() {
  const user = useCurrentUser()
  const permissions = user?.permissions ?? []
  const canViewAllFamilies =
    isPastoralRole(user) ||
    permissions.includes(PERMISSIONS.DISCIPLES_CREATE) ||
    permissions.includes(PERMISSIONS.DISCIPLES_UPDATE)
  const affectationsQuery = usePersonneFamillesDisciples(user?.personne.idPersonne)
  const responsableFamilleQuery = useQuery({
    queryKey: ['famille-disciple-responsable', user?.personne.idPersonne],
    queryFn: () => listFamillesDiscipleResponsable(user?.personne.idPersonne ?? ''),
    enabled: Boolean(user?.personne.idPersonne) && !canViewAllFamilies,
    staleTime: 30_000,
  })

  if (!canViewAllFamilies && (affectationsQuery.isLoading || responsableFamilleQuery.isLoading)) {
    return <ChargementCentre label="Vérification de l'accès aux familles de disciples…" page />
  }

  const leadsFamily = (affectationsQuery.data ?? []).some(
    (affectation) => affectation.actif && canAccessFamilleDisciple(affectation.fonction),
  )
  const isResponsableFamille = (responsableFamilleQuery.data ?? []).length > 0

  if (!canViewAllFamilies && !leadsFamily && !isResponsableFamille) return <ForbiddenPage />

  return <Outlet />
}
