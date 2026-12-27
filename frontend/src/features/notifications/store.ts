import { canSeePilotageDge, isAdminFonctionnel } from '@/features/auth/orgRoles'
import { canMutateUnite, currentUser, isTestBypass, leadsUnite } from '@/lib/writeAccess'
import { PERMISSIONS } from '@/lib/permissions'

export type DemandeSuperviseurStatut = 'en_attente' | 'traitee' | 'refusee'

export type RoleDemandeCompte = 'Superviseur' | 'Chef'

export type DemandeSuperviseur = {
  id: string
  idPersonneCible: string
  nomCible: string
  idDepartement: string
  nomDepartement: string
  idDemandeur: string
  nomDemandeur: string
  roleCible: RoleDemandeCompte
  statut: DemandeSuperviseurStatut
  emailCree?: string
  dateCreation: string
  dateTraitement?: string
  luAdmin: boolean
  luDemandeur: boolean
  masquePar?: string[]
}

const listeners = new Set<() => void>()
let version = 0
let demandes: DemandeSuperviseur[] = []

function emit() {
  version += 1
  listeners.forEach((listener) => listener())
}

export function subscribeDemandes(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getDemandesVersion() {
  return version
}

export function listDemandes() {
  return [...demandes].sort((left, right) => right.dateCreation.localeCompare(left.dateCreation))
}

export function findDemandeEnAttente(
  idPersonneCible: string,
  idDepartement: string,
  roleCible?: RoleDemandeCompte,
) {
  return demandes.find(
    (demande) =>
      demande.statut === 'en_attente' &&
      demande.idPersonneCible === idPersonneCible &&
      demande.idDepartement === idDepartement &&
      (!roleCible || demande.roleCible === roleCible),
  )
}

function canCreateDemandeCompte(input: { idDepartement: string; idDemandeur: string }) {
  if (isTestBypass()) return true
  const user = currentUser()
  if (!user || input.idDemandeur !== user.personne.idPersonne) return false
  if (canSeePilotageDge(user)) return true
  return (
    user.permissions.includes(PERMISSIONS.DEMANDES_CREATE) &&
    (canMutateUnite(input.idDepartement, [PERMISSIONS.DEMANDES_CREATE]) ||
      leadsUnite(user.personne.idPersonne, input.idDepartement))
  )
}

export function createDemandeCompte(input: {
  idPersonneCible: string
  nomCible: string
  idDepartement: string
  nomDepartement: string
  idDemandeur: string
  nomDemandeur: string
  roleCible: RoleDemandeCompte
}) {
  if (!canCreateDemandeCompte(input)) return undefined
  const existing = findDemandeEnAttente(input.idPersonneCible, input.idDepartement, input.roleCible)
  if (existing) return existing

  const created: DemandeSuperviseur = {
    id: crypto.randomUUID(),
    ...input,
    statut: 'en_attente',
    dateCreation: new Date().toISOString(),
    luAdmin: false,
    luDemandeur: false,
    masquePar: [],
  }
  demandes = [created, ...demandes]
  emit()
  return created
}

export function createDemandeSuperviseur(
  input: Omit<Parameters<typeof createDemandeCompte>[0], 'roleCible'> & {
    roleCible?: RoleDemandeCompte
  },
) {
  return createDemandeCompte({ ...input, roleCible: input.roleCible ?? 'Superviseur' })
}

export function traiterDemandeSuperviseur(id: string, emailCree: string) {
  if (!isTestBypass() && !isAdminFonctionnel(currentUser())) return false
  const found = demandes.find((demande) => demande.id === id)
  if (!found || found.statut !== 'en_attente') return false
  found.statut = 'traitee'
  found.emailCree = emailCree
  found.dateTraitement = new Date().toISOString()
  found.luAdmin = true
  found.luDemandeur = false
  emit()
  return true
}

export function refuserDemandeSuperviseur(id: string) {
  if (!isTestBypass() && !isAdminFonctionnel(currentUser())) return false
  const found = demandes.find((demande) => demande.id === id)
  if (!found || found.statut !== 'en_attente') return false
  found.statut = 'refusee'
  found.dateTraitement = new Date().toISOString()
  found.luAdmin = true
  found.luDemandeur = false
  emit()
  return true
}

export function markDemandesLues(input: { admin?: boolean; idDemandeur?: string }) {
  demandes.forEach((demande) => {
    if (input.admin) demande.luAdmin = true
    if (input.idDemandeur && demande.idDemandeur === input.idDemandeur) demande.luDemandeur = true
  })
  emit()
}

export function unreadDemandesCount(input: { isAdmin: boolean; idPersonne?: string }) {
  return demandes.filter((demande) => {
    if (input.isAdmin) return demande.statut === 'en_attente' && !demande.luAdmin
    return (
      Boolean(input.idPersonne) &&
      demande.idDemandeur === input.idPersonne &&
      demande.statut !== 'en_attente' &&
      !demande.luDemandeur &&
      !demande.masquePar?.includes(input.idPersonne)
    )
  }).length
}

export function deleteDemande(id: string, idPersonne: string) {
  const found = demandes.find((demande) => demande.id === id)
  if (!found || found.statut === 'en_attente' || !idPersonne) return false
  found.masquePar = [...new Set([...(found.masquePar ?? []), idPersonne])]
  emit()
  return true
}

export function appliquerEtatDemandes(
  idPersonne: string,
  estAdmin: boolean,
  lus: Set<string>,
  masques: Set<string>,
) {
  let changed = false
  demandes.forEach((demande) => {
    const cle = `d:${demande.id}`
    if (lus.has(cle)) {
      if (estAdmin && !demande.luAdmin) {
        demande.luAdmin = true
        changed = true
      }
      if (demande.idDemandeur === idPersonne && !demande.luDemandeur) {
        demande.luDemandeur = true
        changed = true
      }
    }
    if (masques.has(cle) && !(demande.masquePar ?? []).includes(idPersonne)) {
      demande.masquePar = [...new Set([...(demande.masquePar ?? []), idPersonne])]
      changed = true
    }
  })
  if (changed) emit()
}

export function visibleDemandesPour(idPersonne: string | undefined, isAdmin: boolean) {
  return listDemandes().filter((demande) => {
    if (idPersonne && demande.masquePar?.includes(idPersonne)) return false
    return isAdmin || demande.idDemandeur === idPersonne
  })
}

export function snapshotDemandes() {
  return structuredClone(demandes)
}

export function replaceDemandes(next: DemandeSuperviseur[]) {
  demandes = structuredClone(next)
  emit()
}

export function resetDemandes() {
  demandes = []
  emit()
}
