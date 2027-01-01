export const actionLabels: Record<string, string> = {
  // Session et sécurité
  SESSION_LOGIN: 'Connexion',
  SESSION_LOGIN_FAILED: 'Tentative de connexion échouée',
  SESSION_LOGOUT: 'Déconnexion',
  MFA_PREPARE: 'Double authentification préparée',
  MFA_ACTIVE: 'Double authentification activée',

  // Identité
  PERSONNE_CREATED: 'Personne créée',
  PERSONNE_UPDATED: 'Personne modifiée',
  PERSONNE_DELETED: 'Personne supprimée',
  PHOTO_PROFIL_MAJ: 'Photo de profil modifiée',
  NOTE_PASTORALE_CREATED: 'Note pastorale créée',
  NOTE_PASTORALE_DELETED: 'Note pastorale supprimée',

  // Comptes et accès
  COMPTE_CREATED: 'Compte créé',
  COMPTE_UPDATED: 'Compte modifié',
  COMPTE_DELETED: 'Compte supprimé',
  MEMBRE_CREATED: 'Membre créé',
  MEMBRE_UPDATED: 'Membre modifié',
  MEMBRE_DELETED: 'Membre supprimé',
  MEMBRE_MERGED: 'Fiches membres fusionnées',
  MEMBRE_STATUS_CHANGED: 'Statut du membre modifié',
  ROLE_CREATED: 'Rôle créé',
  ROLE_UPDATED: 'Rôle modifié',
  ROLE_DELETED: 'Rôle supprimé',
  ROLE_ASSIGNED: 'Rôle attribué',
  ROLE_REMOVED: 'Rôle retiré',
  PERMISSION_CREATED: 'Permission créée',
  PERMISSION_UPDATED: 'Permission modifiée',
  PERMISSION_DELETED: 'Permission supprimée',
  PERMISSION_ASSIGNED: 'Permission attribuée',
  PERMISSION_REMOVED: 'Permission retirée',
  PERMISSION_UNASSIGNED: 'Permission retirée',
  ACCES_PAGE_UPDATED: 'Accès aux pages modifié',
  ACCES_PAGE_DELETED: 'Accès aux pages supprimé',

  // Organisation
  SITE_CREATED: 'Site créé',
  SITE_UPDATED: 'Site modifié',
  SITE_DELETED: 'Site supprimé',
  DEPARTEMENT_CREATED: 'Département créé',
  DEPARTEMENT_UPDATED: 'Département modifié',
  DEPARTEMENT_DELETED: 'Département supprimé',
  AFFECTATION_DEPARTEMENT: 'Affectation à un département',
  AFFECTATION_DEPARTEMENT_CLOTUREE: 'Affectation à un département clôturée',

  // Familles d'impact
  FAMILLE_IMPACT_CREATED: "Famille d'impact créée",
  FAMILLE_IMPACT_UPDATED: "Famille d'impact modifiée",
  FAMILLE_IMPACT_DELETED: "Famille d'impact supprimée",
  AFFECTATION_FAMILLE: "Affectation à une famille d'impact",
  AFFECTATION_FAMILLE_CLOTUREE: "Affectation à une famille d'impact clôturée",
  PRESENCES_FAMILLE_ENREGISTREES: 'Présences de la famille enregistrées',

  // Familles disciples
  FAMILLE_DISCIPLE_CREATED: 'Famille disciple créée',
  FAMILLE_DISCIPLE_UPDATED: 'Famille disciple modifiée',
  FAMILLE_DISCIPLE_DELETED: 'Famille disciple supprimée',
  COMPOSITION_FAMILLE_DISCIPLE_AJOUTEE: 'Membre ajouté à la famille disciple',
  COMPOSITION_FAMILLE_DISCIPLE_MODIFIEE: 'Composition de la famille disciple modifiée',
  COMPOSITION_FAMILLE_DISCIPLE_RETISEE: 'Membre retiré de la famille disciple',
  AFFECTATION_FAMILLE_DISCIPLE: 'Affectation à une famille disciple',
  AFFECTATION_FAMILLE_DISCIPLE_CLOTUREE: 'Affectation à une famille disciple clôturée',
  PRESENCES_FAMILLE_DISCIPLE_ENREGISTREES: 'Présences de la famille disciple enregistrées',
  PROGRAMMATION_FAMILLE_DISCIPLE_DEFINIE: 'Programmation de la famille disciple définie',
  PROGRAMMATION_FAMILLE_DISCIPLE_RETIREE: 'Programmation de la famille disciple retirée',
  CHECKLIST_PREPARATION_CULTE_MAJ: 'Checklist de préparation du culte mise à jour',

  // Regroupements familiaux
  REGROUPEMENT_FAMILIAL_CREATED: 'Regroupement familial créé',
  RELATION_FAMILIALE_AJOUTEE: 'Relation familiale ajoutée',
  RELATION_FAMILIALE_RETINEE: 'Relation familiale retirée',

  // Pilotage
  PILOTAGE_MAJ: 'Pilotage mis à jour',
  ETAT_NOTIFICATIONS_MAJ: 'État des notifications mis à jour',
}

export const entiteTypeLabels: Record<string, string> = {
  personne: 'Personne',
  compte: 'Compte',
  membre: 'Membre',
  role: 'Rôle',
  permission: 'Permission',
  site: 'Site',
  departement: 'Département',
  affectation_role: 'Affectation de rôle',
  famille: 'Famille',
  famille_impact: "Famille d'impact",
  famille_disciple: 'Famille disciple',
  note_pastorale: 'Note pastorale',
  notification_etat: 'État des notifications',
  pilotage: 'Pilotage',
  programmation_famille_disciple: 'Programmation famille disciple',
  relation_familiale: 'Relation familiale',
}

export function labelAction(action: string) {
  return actionLabels[action] ?? action
}

export function labelEntiteType(entiteType: string) {
  return entiteTypeLabels[entiteType] ?? entiteType
}
