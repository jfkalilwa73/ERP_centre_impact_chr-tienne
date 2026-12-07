import { Outlet } from 'react-router-dom'
import { isPastoralRole } from '@/features/auth/orgRoles'
import { ForbiddenPage } from '@/pages/ForbiddenPage'
import { useCurrentUser } from '@/stores/authStore'

/** Les rôles pastoraux consultent les tableaux principaux, pas les fiches par unité. */
export function PastoralDashboardOnlyRoute() {
  if (isPastoralRole(useCurrentUser())) return <ForbiddenPage />
  return <Outlet />
}
