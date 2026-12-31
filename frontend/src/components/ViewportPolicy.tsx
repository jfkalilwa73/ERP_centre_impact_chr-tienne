import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const VIEWPORT_ZOOM_OFF =
  'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover'
const VIEWPORT_ZOOM_ON = 'width=device-width, initial-scale=1.0, viewport-fit=cover'

/**
 * Le viewport est une balise unique pour toute la SPA : on la reecrit a
 * chaque changement de route. Le zoom est bloque sur les ecrans d'auth
 * (la saisie du mot de passe declenche sinon un zoom iOS generet),
 * mais reste disponible dans le reste de l'application (tableaux,
 * cartes, listes longues).
 */
export function ViewportPolicy() {
  const { pathname } = useLocation()

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
    if (!meta) return
    meta.content = pathname.startsWith('/connexion') ? VIEWPORT_ZOOM_OFF : VIEWPORT_ZOOM_ON
  }, [pathname])

  return null
}
