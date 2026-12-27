import { Outlet, useParams } from 'react-router-dom'
import { ChargementCentre } from '@/components/ui/Chargement'
import { isPastoralRole } from '@/features/auth/orgRoles'
import { listFamillesDiscipleResponsable } from '@/features/familles-disciples/api'
import { ForbiddenPage } from '@/pages/ForbiddenPage'
import { useCurrentUser } from '@/stores/authStore'
import { useQuery } from '@tanstack/react-query'

/** Page de détail d'une famille disciple : pastoraux interdits, responsables de leur propre famille autorisés. */
export function FamilleDiscipleDetailAccessRoute() {
  const user = useCurrentUser()
  const { familleDiscipleId } = useParams<{ familleDiscipleId: string }>()

  // Vérifier si l'utilisateur est responsable de cette famille
  const responsableFamilleQuery = useQuery({
    queryKey: ['famille-disciple-responsable', user?.personne.idPersonne],
    queryFn: () => listFamillesDiscipleResponsable(user?.personne.idPersonne ?? ''),
    enabled: Boolean(user?.personne.idPersonne) && !isPastoralRole(user),
    staleTime: 30_000,
  })

  // Les rôles pastoraux ne doivent pas voir les fiches par unité
  if (isPastoralRole(user)) {
    return <ForbiddenPage />
  }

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

  return <Outlet />
}
