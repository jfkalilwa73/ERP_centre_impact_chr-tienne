/**
 * 20 rôles de référence du cahier des charges, plus les fonctions
 * opérationnelles déjà en service (accueil, chef de famille d'impact,
 * responsable des familles des disciples).
 */
export const ROLE_CODES = {
  ADMIN_FONCTIONNEL: 'ADMIN_FONCTIONNEL',
  ADMIN_TECHNIQUE: 'ADMIN_TECHNIQUE',
  PASTEUR: 'PASTEUR',
  CONSEIL_PASTORAL: 'CONSEIL_PASTORAL',
  MEMBRE_DGE: 'MEMBRE_DGE',
  SUPERVISEUR: 'SUPERVISEUR',
  CHEF_DEPARTEMENT: 'CHEF_DEPARTEMENT',
  RESPONSABLE_PROJETS: 'RESPONSABLE_PROJETS',
  FINANCE_COMPTABLE: 'FINANCE_COMPTABLE',
  CAISSIER: 'CAISSIER',
  RH: 'RH',
  ACHATS: 'ACHATS',
  LOGISTIQUE: 'LOGISTIQUE',
  PROTOCOLE_PASTEUR: 'PROTOCOLE_PASTEUR',
  AUDIT_COMPLIANCE: 'AUDIT_COMPLIANCE',
  SECRETARIAT: 'SECRETARIAT',
  ARCHIVISTE: 'ARCHIVISTE',
  TECHNICIEN: 'TECHNICIEN',
  BENEVOLE: 'BENEVOLE',
  MEMBRE: 'MEMBRE',
  RESPONSABLE_ACCUEIL: 'RESPONSABLE_ACCUEIL',
  CHEF_FAMILLE: 'CHEF_FAMILLE',
  RESPONSABLE_DISCIPLES: 'RESPONSABLE_DISCIPLES',
} as const

function normalizedRoleName(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

/** Maps legacy ADMIN_* names to the canonical scoped role used by the UI. */
export function canonicalRoleCode(role: { code: string; nom: string }) {
  const normalizedName = normalizedRoleName(role.nom)
  if (
    role.code === ROLE_CODES.CHEF_DEPARTEMENT ||
    (role.code.toUpperCase().startsWith('ADMIN_') && normalizedName === 'chef de departement')
  ) {
    return ROLE_CODES.CHEF_DEPARTEMENT
  }
  if (
    role.code === ROLE_CODES.SUPERVISEUR ||
    (role.code.toUpperCase().startsWith('ADMIN_') && normalizedName === 'superviseur')
  ) {
    return ROLE_CODES.SUPERVISEUR
  }
  const code = role.code.toUpperCase()
  if (
    code === ROLE_CODES.CHEF_FAMILLE ||
    (code.startsWith('CHEF_FAMILLE') && !code.includes('DISCIPLE')) ||
    (normalizedName.includes('chef de famille') && !normalizedName.includes('disciple'))
  ) {
    return ROLE_CODES.CHEF_FAMILLE
  }
  return role.code
}
