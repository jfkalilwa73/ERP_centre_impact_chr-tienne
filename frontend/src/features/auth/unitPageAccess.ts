import { useMemo } from 'react'
import type { UnitPageAccessRule } from '@/features/permissions/unitAccessApi'
import { usePersonneUnitPageRules } from '@/features/permissions/unitAccessHooks'
import { useCurrentUser } from '@/stores/authStore'
import { isPastoralRole } from './orgRoles'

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
  { id: 'familles-disciples', label: 'Familles des Disciples', path: '/familles-disciples' },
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

export function unitPageRulesForUnit(
  rules: readonly UnitPageAccessRule[] | undefined,
  kind: UnitAccessKind,
  unitId: string | undefined,
): UnitPageAccessRule | undefined {
  if (!unitId) return undefined
  return rules?.find((rule) => rule.typeUnite === kind && rule.idUnite === unitId)
}

export function useUnitPageAccess(kind: UnitAccessKind, unitId?: string, personneId?: string) {
  const user = useCurrentUser()
  const rulesQuery = usePersonneUnitPageRules(personneId)
  const rule = useMemo(
    () => unitPageRulesForUnit(rulesQuery.data, kind, unitId),
    [kind, rulesQuery.data, unitId],
  )
  const isMissingApi = rulesQuery.error instanceof Error && 'status' in rulesQuery.error && rulesQuery.error.status === 404

  return {
    configured: Boolean(rule),
    isLoading: rulesQuery.isLoading,
    error: isMissingApi ? undefined : rulesQuery.error,
    canView(page: UnitDetailPageId, defaultAllowed: boolean) {
      if (!defaultAllowed) return false
      if (isPastoralRole(user)) return true
      if (isMissingApi) return defaultAllowed
      // Règles en cours de lecture ou en échec : ne rien afficher pour éviter
      // le scintillement des onglets et des erreurs 403 provisoires.
      if (rulesQuery.isLoading || rulesQuery.isError) return false
      if (!rule) return defaultAllowed
      return rule.pages.includes(page)
    },
  }
}
