export type UnitAccessKind = 'departement' | 'famille'

export const APPLICATION_PAGES = [
  { id: 'accueil', label: 'Accueil', path: '/' },
  { id: 'notifications', label: 'Notifications', path: '/notifications' },
  { id: 'personnes', label: 'Personnes', path: '/personnes' },
  { id: 'departements', label: 'Départements', path: '/departements' },
  { id: 'departements-suivi', label: 'Suivi DGE des départements', path: '/departements/suivi' },
  { id: 'departements-rapports', label: 'Rapports reçus des départements', path: '/departements/rapports' },
  { id: 'familles', label: "Familles d’impact", path: '/familles' },
  { id: 'familles-suivi', label: 'Suivi DGE des familles', path: '/familles/suivi' },
  { id: 'familles-rapports', label: 'Rapports reçus des familles', path: '/familles/rapports' },
  { id: 'comptes', label: 'Comptes', path: '/comptes' },
  { id: 'sites', label: 'Sites', path: '/sites' },
  { id: 'roles', label: 'Rôles', path: '/roles' },
  { id: 'permissions', label: 'Permissions', path: '/permissions' },
  { id: 'audit', label: 'Audit', path: '/audit' },
] as const

export const UNIT_DETAIL_PAGES = [
  { id: 'tableau', label: 'Synthèse' },
  { id: 'membres', label: 'Membres' },
  { id: 'activites', label: 'Activités' },
  { id: 'budget', label: 'Budget' },
  { id: 'rapports', label: 'Rapports' },
] as const

export type UnitDetailPageId = (typeof UNIT_DETAIL_PAGES)[number]['id']
export type ApplicationPageId = (typeof APPLICATION_PAGES)[number]['id']
export type UnitPageId = UnitDetailPageId | ApplicationPageId

/**
 * Per-unit page permissions are intentionally inactive until the backend
 * provides durable AOC storage and enforces the same rules on its API routes.
 */
export function hasUnitApplicationPageRuleForPerson(_personneId: string, _snapshot?: string) {
  return false
}

export function getUnitPageRule(
  _kind: UnitAccessKind,
  _unitId: string,
  _personneId: string,
): UnitPageId[] | null {
  return null
}

export function getUnitApplicationPageRule(
  _kind: UnitAccessKind,
  _unitId: string,
  _personneId: string,
  _snapshot?: string,
): ApplicationPageId[] | null {
  return null
}

export function useUnitPageRulesSnapshot() {
  return '{}'
}

export function saveUnitPageRule(
  _kind: UnitAccessKind,
  _unitId: string,
  _personneId: string,
  _pages: readonly UnitPageId[],
  _applicationPagesConfigured = true,
): boolean {
  return false
}

export function clearUnitPageRule(
  _kind: UnitAccessKind,
  _unitId: string,
  _personneId: string,
): boolean {
  return false
}

export function useUnitPageAccess(_kind: UnitAccessKind, _unitId?: string, _personneId?: string) {
  return {
    configured: false,
    canView(_page: UnitDetailPageId, defaultAllowed: boolean) {
      return defaultAllowed
    },
  }
}
