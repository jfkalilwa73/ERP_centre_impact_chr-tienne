import { Navigate, Outlet, useLocation } from 'react-router-dom'
import {
  useApplicationPageAccess,
  applicationPageFromPath,
  defaultLandingPath,
} from '@/features/auth/applicationPageAccess'
import { useAccessScope } from '@/features/auth/accessScope'
import { ChargementCentre } from '@/components/ui/Chargement'
import { ForbiddenPage } from '@/pages/ForbiddenPage'
import { Alert } from '@/components/ui/Alert'
import { useCurrentUser } from '@/stores/authStore'

export function AppPageAccessRoute() {
  const location = useLocation()
  const user = useCurrentUser()
  const pageAccess = useApplicationPageAccess()
  const scope = useAccessScope()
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
  if (!pageAccess.canView(page)) {
    if (page === 'accueil') {
      if (scope.isScoped) {
        if (scope.isLoading) {
          return <ChargementCentre label="Vérification de votre espace…" page />
        }
        if (scope.isResponsableFamilleDisciple) {
          return <Navigate to={scope.homePath} replace />
        }
      }
      const landingPath = defaultLandingPath(user, pageAccess.canView)
      if (landingPath) return <Navigate to={landingPath} replace />
    }

    return <ForbiddenPage />
  }

  return <Outlet />
}
