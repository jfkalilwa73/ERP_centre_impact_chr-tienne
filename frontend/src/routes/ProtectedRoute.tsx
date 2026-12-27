import { Navigate, Outlet } from 'react-router-dom'
import { useIsAuthenticated } from '@/stores/authStore'

export function ProtectedRoute() {
  const isAuthenticated = useIsAuthenticated()

  if (!isAuthenticated) {
    return <Navigate to="/connexion" replace />
  }

  return <Outlet />
}

/** Réservé aux visiteurs non connectés (écran de connexion). */
export function GuestRoute() {
  const isAuthenticated = useIsAuthenticated()

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
