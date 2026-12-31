import { PERMISSIONS } from '@/lib/permissions'
import { ROLE_CODES } from '@/lib/roleCodes'
import type { CurrentUser } from '@/types'

const PERMISSIONS_ADMIN_INTERDITES_AU_PASTORAL = new Set<string>([
  PERMISSIONS.COMPTES_CREATE,
  PERMISSIONS.COMPTES_UPDATE,
  PERMISSIONS.COMPTES_DELETE,
  PERMISSIONS.SITES_CREATE,
  PERMISSIONS.SITES_UPDATE,
  PERMISSIONS.SITES_DELETE,
  PERMISSIONS.ROLES_READ,
  PERMISSIONS.ROLES_MANAGE,
  PERMISSIONS.AUDIT_READ,
  PERMISSIONS.SYSTEME_MANAGE,
])

const PERMISSIONS_LECTURE_PASTORALE = new Set<string>([
  PERMISSIONS.MEMBRES_READ,
  PERMISSIONS.FAMILLES_READ,
  PERMISSIONS.DEPARTEMENTS_READ,
  PERMISSIONS.COMPTES_READ,
  PERMISSIONS.SITES_READ,
])

export function isPastoralRole(user?: CurrentUser | null) {
  return (
    user?.roles.some(
      (role) => role.code === ROLE_CODES.PASTEUR || role.code === ROLE_CODES.CONSEIL_PASTORAL,
    ) ?? false
  )
}

export function pastoralPermissionOverride(
  user: CurrentUser | null | undefined,
  code: string,
): boolean | undefined {
  if (!isPastoralRole(user)) return undefined
  if (PERMISSIONS_LECTURE_PASTORALE.has(code)) return true
  if (PERMISSIONS_ADMIN_INTERDITES_AU_PASTORAL.has(code)) return false
  return undefined
}

export function hasEffectivePermission(
  user: CurrentUser | null | undefined,
  code: string,
  fallbackPermissions: readonly string[] = user?.permissions ?? [],
) {
  return pastoralPermissionOverride(user, code) ?? fallbackPermissions.includes(code)
}

export function isMembreDge(user?: CurrentUser | null) {
  return user?.roles.some((role) => role.code === ROLE_CODES.MEMBRE_DGE) ?? false
}

const ROLES_SUPERVISION_DISCIPLES = new Set<string>([
  ROLE_CODES.PASTEUR,
  ROLE_CODES.CONSEIL_PASTORAL,
  ROLE_CODES.ADMIN_FONCTIONNEL,
  ROLE_CODES.MEMBRE_DGE,
])

/** Supervision complète des Familles des Disciples : mêmes rôles que le backend. */
export function isSupervisionDisciple(user?: CurrentUser | null) {
  return user?.roles.some((role) => ROLES_SUPERVISION_DISCIPLES.has(role.code)) ?? false
}

export function isAdminFonctionnel(user?: CurrentUser | null) {
  const permissions = user?.permissions ?? []
  return permissions.includes(PERMISSIONS.COMPTES_CREATE) && permissions.includes(PERMISSIONS.ROLES_MANAGE)
}

/** La DGE pilote les superviseurs, qui accompagnent les chefs. L’admin voit ce pilotage. */
export function canSeePilotageDge(user?: CurrentUser | null, permissions?: readonly string[]) {
  if (isPastoralRole(user)) return false
  const codes = permissions ?? user?.permissions ?? []
  return (
    isMembreDge(user) ||
    (codes.includes(PERMISSIONS.COMPTES_CREATE) && codes.includes(PERMISSIONS.ROLES_MANAGE))
  )
}

/** Lecture de toutes les unités : DGE, admin, pasteur. Pas un simple catalogue. */
export function canSeeAllUnits(user?: CurrentUser | null) {
  return (
    isPastoralRole(user) ||
    canSeePilotageDge(user) ||
    (user?.permissions.includes(PERMISSIONS.PASTORALE_NOTES) ?? false)
  )
}
