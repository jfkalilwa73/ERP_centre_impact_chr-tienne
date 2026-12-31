import { useMemo } from 'react'
import { usePersonneAffectations, usePersonneFamilles } from '@/features/personnes/hooks'
import { usePersonneUnitPageRules } from '@/features/permissions/unitAccessHooks'
import { useCurrentUser } from '@/stores/authStore'
import { PERMISSIONS } from '@/lib/permissions'
import { canSeeAllUnits, hasEffectivePermission, isPastoralRole } from './orgRoles'
import { canonicalRoleCode, ROLE_CODES } from '@/lib/roleCodes'
import type { ApplicationPageId } from './unitPageAccess'
import type { CurrentUser } from '@/types'

function matchesPath(pathname: string, basePath: string) {
  return pathname === basePath || pathname.startsWith(`${basePath}/`)
}

export function applicationPageFromPath(pathname: string): ApplicationPageId | null {
  const path = pathname.replace(/\/+$/, '') || '/'

  if (path === '/') return 'accueil'
  if (matchesPath(path, '/notifications')) return 'notifications'
  if (matchesPath(path, '/personnes')) return 'personnes'
  if (path === '/departements/suivi') return 'departements-suivi'
  if (path === '/departements/rapports') return 'departements-rapports'
  if (path === '/departements') return 'departements'
  if (path.startsWith('/departements/')) return null
  if (matchesPath(path, '/familles-disciples')) return 'familles-disciples'
  if (path === '/familles/suivi') return 'familles-suivi'
  if (path === '/familles/rapports') return 'familles-rapports'
  if (path === '/familles') return 'familles'
  if (path.startsWith('/familles/')) return null
  if (matchesPath(path, '/comptes')) return 'comptes'
  if (matchesPath(path, '/sites')) return 'sites'
  if (matchesPath(path, '/roles')) return 'roles'
  if (matchesPath(path, '/permissions')) return 'permissions'
  if (matchesPath(path, '/audit')) return 'audit'
  return null
}

function isNotFound(error: unknown) {
  return error instanceof Error && 'status' in error && error.status === 404
}

/** Choisit une page d’arrivée autorisée pour les rôles qui n’ont pas accès au tableau d’accueil. */
export function defaultLandingPath(
  user: CurrentUser | null,
  canViewPage: (page: ApplicationPageId, roleAllows?: boolean) => boolean,
): string | null {
  if (!user || isPastoralRole(user)) return null

  const can = (code: string) => hasEffectivePermission(user, code, user.permissions)
  const destinations: {
    path: string
    permission: boolean
    page?: ApplicationPageId
  }[] = [
    { path: '/personnes', permission: can(PERMISSIONS.MEMBRES_READ), page: 'personnes' },
    { path: '/familles-disciples', permission: can(PERMISSIONS.DISCIPLES_READ) },
    {
      path: '/departements',
      permission: can(PERMISSIONS.DEPARTEMENTS_READ) || can(PERMISSIONS.ROLES_MANAGE),
      page: 'departements',
    },
    { path: '/notifications', permission: can(PERMISSIONS.DEMANDES_READ), page: 'notifications' },
    { path: '/comptes', permission: can(PERMISSIONS.COMPTES_READ), page: 'comptes' },
    { path: '/sites', permission: can(PERMISSIONS.SITES_READ), page: 'sites' },
    {
      path: '/roles',
      permission: can(PERMISSIONS.ROLES_READ) || can(PERMISSIONS.ROLES_MANAGE),
      page: 'roles',
    },
    {
      path: '/audit',
      permission: can(PERMISSIONS.AUDIT_READ) || can(PERMISSIONS.ROLES_MANAGE),
      page: 'audit',
    },
  ]

  return destinations.find(
    (destination) =>
      destination.permission &&
      (!destination.page || canViewPage(destination.page, destination.permission)),
  )?.path ?? null
}

/** Les droits de pages globales sont lus depuis les règles AOC des unités actives. */
export function useApplicationPageAccess() {
  const user = useCurrentUser()
  const personneId = user?.personne.idPersonne
  const rulesQuery = usePersonneUnitPageRules(personneId)
  const rules = rulesQuery.data ?? []
  const configureReglesGlobales = rules.filter((rule) => rule.pagesApplicationConfigurees)
  const needsDepartmentMembership = configureReglesGlobales.some((rule) => rule.typeUnite === 'departement')
  const needsFamilyMembership = configureReglesGlobales.some((rule) => rule.typeUnite === 'famille')
  const departementsQuery = usePersonneAffectations(personneId, needsDepartmentMembership)
  const famillesQuery = usePersonneFamilles(personneId, needsFamilyMembership)

  const activeDepartmentIds = useMemo(
    () => new Set((departementsQuery.data ?? []).filter((item) => item.actif).map((item) => item.idDepartement)),
    [departementsQuery.data],
  )
  const activeFamilyIds = useMemo(
    () => new Set((famillesQuery.data ?? []).filter((item) => item.actif).map((item) => item.idFamille)),
    [famillesQuery.data],
  )
  const activeGlobalRules = configureReglesGlobales.filter((rule) =>
    rule.typeUnite === 'departement'
      ? activeDepartmentIds.has(rule.idUnite)
      : activeFamilyIds.has(rule.idUnite),
  )

  const accessApiUnavailable = isNotFound(rulesQuery.error)
  const isLoading =
    !accessApiUnavailable &&
    (rulesQuery.isLoading ||
      (needsDepartmentMembership && departementsQuery.isLoading) ||
      (needsFamilyMembership && famillesQuery.isLoading))
  const isError =
    !accessApiUnavailable &&
    (rulesQuery.isError ||
      (needsDepartmentMembership && departementsQuery.isError) ||
      (needsFamilyMembership && famillesQuery.isError))
  const error = rulesQuery.error ?? departementsQuery.error ?? famillesQuery.error
  const needsExplicitDepartmentListGrant = Boolean(
    user &&
      !canSeeAllUnits(user) &&
      user.roles.some((role) => {
        const code = canonicalRoleCode(role)
        return code === ROLE_CODES.CHEF_DEPARTEMENT || code === ROLE_CODES.SUPERVISEUR
      }),
  )

  return {
    isLoading,
    isError,
    error,
    hasConfiguredRules: activeGlobalRules.length > 0,
    canView(page: ApplicationPageId, roleAllows = true) {
      if (!roleAllows) return false
      // Les règles d’unité ne peuvent pas ouvrir l’accueil général à un rôle non pastoral.
      if (page === 'accueil') return isPastoralRole(user)
      if (isPastoralRole(user)) return true
      if (isError) return false
      // Pendant le chargement des règles, l'accès est inconnu : ne rien afficher
      // évite le scintillement des options autorisées puis masquées.
      if (isLoading) return false
      if (needsExplicitDepartmentListGrant && page === 'departements') {
        return activeGlobalRules.some((rule) => rule.pages.includes(page))
      }
      if (activeGlobalRules.length === 0) return roleAllows
      return activeGlobalRules.some((rule) => rule.pages.includes(page))
    },
  }
}
