import { Outlet, useLocation } from 'react-router-dom'
import { useApplicationPageAccess, applicationPageFromPath } from '@/features/auth/applicationPageAccess'
import { ChargementCentre } from '@/components/ui/Chargement'
import { ForbiddenPage } from '@/pages/ForbiddenPage'
import { Alert } from '@/components/ui/Alert'

export function AppPageAccessRoute() {
  const location = useLocation()
  const pageAccess = useApplicationPageAccess()
  const page = applicationPageFromPath(location.pathname)

  if (page === null) return <Outlet />
  if (pageAccess.isLoading) return <ChargementCentre label="Vérification de l’accès aux pages…" page />
  if (pageAccess.isError) {
    return (
      <Alert variant="error" title="Impossible de vérifier vos accès">
        {pageAccess.error instanceof Error
          ? pageAccess.error.message
          : 'Rechargez la page ou contactez un administrateur.'}
      </Alert>
    )
  }
  if (!pageAccess.canView(page)) return <ForbiddenPage />

  return <Outlet />
}
