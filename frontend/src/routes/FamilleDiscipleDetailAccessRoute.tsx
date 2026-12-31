import { Outlet, useParams } from 'react-router-dom'
import { ChargementCentre } from '@/components/ui/Chargement'
import { isMembreDge, isPastoralRole, isSupervisionDisciple } from '@/features/auth/orgRoles'
import { listFamillesDiscipleResponsable } from '@/features/familles-disciples/api'
import { ForbiddenPage } from '@/pages/ForbiddenPage'
import { useCurrentUser } from '@/stores/authStore'
import { useQuery } from '@tanstack/react-query'

/** Page de détail d'une famille disciple : pastoraux interdits, responsables de leur propre famille autorisés. */
export function FamilleDiscipleDetailAccessRoute() {
  const user = useCurrentUser()
  const { familleDiscipleId } = useParams<{ familleDiscipleId: string }>()

  const estSupervision = isSupervisionDisciple(user)

  // Vérifier si l'utilisateur est responsable de cette famille
  const responsableFamilleQuery = useQuery({
    queryKey: ['famille-disciple-responsable', user?.personne.idPersonne],
    queryFn: () => listFamillesDiscipleResponsable(user?.personne.idPersonne ?? ''),
    enabled: Boolean(user?.personne.idPersonne) && !isPastoralRole(user) && !estSupervision,
    staleTime: 30_000,
  })

  // Les rôles pastoraux et les membres de la DGE ne doivent pas voir les fiches par unité
  if (isPastoralRole(user) || isMembreDge(user)) {
    return <ForbiddenPage />
  }

  // Les rôles de supervision non pastoraux (admin fonctionnel, DGE) voient toutes les fiches.
  if (!estSupervision) {
    if (responsableFamilleQuery.isLoading) {
      return <ChargementCentre label="Vérification de l'accès à la famille…" page />
    }

    const userFamilyIds = (responsableFamilleQuery.data ?? []).map(
      (famille) => famille.idFamilleDisciple,
    )

    // L'utilisateur doit être responsable de cette famille spécifique
    if (!familleDiscipleId || !userFamilyIds.includes(familleDiscipleId)) {
      return <ForbiddenPage />
    }
  }

  return <Outlet />
}
