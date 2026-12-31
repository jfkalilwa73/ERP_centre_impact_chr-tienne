import { canSeePilotageDge } from '@/features/auth/orgRoles'
import {
  clampText,
  canMutateUnite,
  currentUser,
  isTestBypass,
  MAX_DESCRIPTION,
} from '@/lib/writeAccess'
import { PERMISSIONS } from '@/lib/permissions'

export type CirculationKind =
  | 'rapport'
  | 'budget'
  | 'activite'
  | 'alerte'
  | 'rappel'
  | 'compte_rendu'
  | 'demande'

export type CirculationReponse = {
  id: string
  texte: string
  idAuteur: string
  nomAuteur: string
  date: string
}

export type Circulation = {
  id: string
  kind: CirculationKind
  titre: string
  description: string
  idDepartementSource: string
  nomDepartementSource: string
  idDepartementCible: string
  nomDepartementCible: string
  idAuteur: string
  nomAuteur: string
  dateCreation: string
  reponses: CirculationReponse[]
  luPar: string[]
  masquePar?: string[]
  sourceKey?: string
  idPersonnesNotifiees?: string[]
}

const listeners = new Set<() => void>()
let version = 0
let circulations: Circulation[] = []

function emit() {
  version += 1
  listeners.forEach((listener) => listener())
}

export function subscribeCirculations(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getCirculationsVersion() {
  return version
}

export function kindLabel(kind: CirculationKind) {
  if (kind === 'budget') return 'Demande de budget'
  if (kind === 'activite') return 'Activité'
  if (kind === 'alerte') return 'Alerte'
  if (kind === 'rappel') return 'Rappel aux membres'
  if (kind === 'compte_rendu') return 'Compte rendu demandé'
  if (kind === 'demande') return 'Demande du DGE'
  return 'Rapport'
}

type CirculationInput = {
  kind: CirculationKind
  titre: string
  description: string
  idDepartementSource: string
  nomDepartementSource: string
  idDepartementCible: string
  nomDepartementCible: string
  idAuteur: string
  nomAuteur: string
  sourceKey?: string
  idPersonnesNotifiees?: string[]
}

function canCreateCirculation(input: CirculationInput) {
  if (isTestBypass()) return true
  const user = currentUser()
  if (!user) return false
  if (input.idAuteur !== user.personne.idPersonne) return false
  if (input.kind === 'alerte' || input.kind === 'compte_rendu') return false
  if (input.kind === 'demande') return canSeePilotageDge(user)
  const needed =
    input.kind === 'budget'
      ? [PERMISSIONS.BUDGET_REQUEST]
      : input.kind === 'rapport'
        ? [PERMISSIONS.RAPPORTS_CREATE, PERMISSIONS.BUDGET_REQUEST]
        : [PERMISSIONS.ACTIVITES_CREATE, PERMISSIONS.ACTIVITES_UPDATE, PERMISSIONS.DEMANDES_CREATE]
  return canMutateUnite(input.idDepartementSource, needed)
}

function toCirculation(input: CirculationInput): Circulation {
  return {
    id: crypto.randomUUID(),
    ...input,
    titre: clampText(input.titre),
    description: clampText(input.description, MAX_DESCRIPTION),
    dateCreation: new Date().toISOString(),
    reponses: [],
    luPar: [input.idAuteur],
    masquePar: [],
    idPersonnesNotifiees: input.idPersonnesNotifiees?.length
      ? [...input.idPersonnesNotifiees]
      : undefined,
  }
}

export function createCirculation(input: CirculationInput) {
  if (!canCreateCirculation(input)) return undefined
  const created = toCirculation(input)
  circulations = [created, ...circulations]
  emit()
  return created
}

export function upsertCirculation(input: CirculationInput) {
  if (!canCreateCirculation(input)) return undefined
  if (input.sourceKey) {
    const found = circulations.find((item) => item.sourceKey === input.sourceKey)
    if (found) {
      found.kind = input.kind
      found.titre = clampText(input.titre)
      found.description = clampText(input.description, MAX_DESCRIPTION)
      found.idDepartementSource = input.idDepartementSource
      found.nomDepartementSource = input.nomDepartementSource
      found.idDepartementCible = input.idDepartementCible
      found.nomDepartementCible = input.nomDepartementCible
      found.idAuteur = input.idAuteur
      found.nomAuteur = input.nomAuteur
      found.idPersonnesNotifiees = input.idPersonnesNotifiees?.length
        ? [...input.idPersonnesNotifiees]
        : undefined
      found.dateCreation = new Date().toISOString()
      found.luPar = [...new Set([...found.luPar, input.idAuteur])]
      emit()
      return found
    }
  }
  return createCirculation(input)
}

export function deleteCirculationsBySourceKey(sourceKey: string) {
  const next = circulations.filter((item) => item.sourceKey !== sourceKey)
  if (next.length === circulations.length) return
  circulations = next
  emit()
}

export function listCirculations() {
  return [...circulations].sort((left, right) => right.dateCreation.localeCompare(left.dateCreation))
}

export function visibleCirculations(input: {
  idPersonne?: string
  isAdmin: boolean
  isPasteur: boolean
  isDge?: boolean
  isConseilPastoral?: boolean
  isGestionPersonnes?: boolean
  superviseurDepartementIds: string[]
  chefDepartementIds: string[]
}) {
  return listCirculations().filter((item) => {
    if (input.idPersonne && item.masquePar?.includes(input.idPersonne)) return false
    if (input.isAdmin || input.isPasteur || input.isDge) return true
    if (input.isConseilPastoral && item.sourceKey?.startsWith('checklist-culte:')) return true
    if (input.isGestionPersonnes && item.sourceKey?.startsWith('nouvelle-adhesion:')) return true
    if (input.idPersonne && item.idPersonnesNotifiees?.includes(input.idPersonne)) return true
    if (item.idAuteur === input.idPersonne) return true
    if (input.chefDepartementIds.includes(item.idDepartementCible)) return true
    if (input.chefDepartementIds.includes(item.idDepartementSource)) return true
    return (
      input.superviseurDepartementIds.includes(item.idDepartementSource) ||
      input.superviseurDepartementIds.includes(item.idDepartementCible)
    )
  })
}

export function canReplyCirculation(item: Circulation, chefDepartementIds: string[]) {
  if (item.kind === 'alerte' || item.kind === 'rappel' || item.kind === 'compte_rendu') return false
  return chefDepartementIds.includes(item.idDepartementCible)
}

export function repondreCirculation(
  id: string,
  input: { texte: string; idAuteur: string; nomAuteur: string },
  chefDepartementIds: string[],
) {
  const found = circulations.find((item) => item.id === id)
  if (!found || !canReplyCirculation(found, chefDepartementIds)) return false
  if (!isTestBypass()) {
    const user = currentUser()
    if (!user || input.idAuteur !== user.personne.idPersonne) return false
  }
  const texte = clampText(input.texte, MAX_DESCRIPTION)
  if (!texte) return false
  found.reponses = [
    ...found.reponses,
    {
      id: crypto.randomUUID(),
      texte,
      idAuteur: input.idAuteur,
      nomAuteur: input.nomAuteur,
      date: new Date().toISOString(),
    },
  ]
  emit()
  return true
}

export function markCirculationsLues(idPersonne: string, items: Circulation[]) {
  items.forEach((item) => {
    if (!item.luPar.includes(idPersonne)) item.luPar = [...item.luPar, idPersonne]
  })
  emit()
}

export function appliquerEtatNotifications(
  idPersonne: string,
  lus: Set<string>,
  masques: Set<string>,
) {
  let changed = false
  circulations.forEach((item) => {
    const cle = `c:${item.sourceKey ?? item.id}`
    if (lus.has(cle) && !item.luPar.includes(idPersonne)) {
      item.luPar = [...item.luPar, idPersonne]
      changed = true
    }
    if (masques.has(cle) && !(item.masquePar ?? []).includes(idPersonne)) {
      item.masquePar = [...new Set([...(item.masquePar ?? []), idPersonne])]
      changed = true
    }
  })
  if (changed) emit()
}

export function unreadCirculationsCount(
  idPersonne: string,
  visible: Circulation[],
) {
  return visible.filter((item) => !item.luPar.includes(idPersonne)).length
}

function masquerPour(item: Circulation, idPersonne: string) {
  item.masquePar = [...new Set([...(item.masquePar ?? []), idPersonne])]
}

export function deleteCirculation(id: string, idPersonne: string) {
  const found = circulations.find((item) => item.id === id)
  if (!found || !idPersonne) return false
  masquerPour(found, idPersonne)
  emit()
  return true
}

export function deleteCirculations(ids: string[], idPersonne: string) {
  const targets = circulations.filter((item) => ids.includes(item.id))
  if (!idPersonne || targets.length === 0) return false
  targets.forEach((item) => masquerPour(item, idPersonne))
  emit()
  return true
}

export function replaceAlertes(next: Circulation[]) {
  const derived = (item: Circulation) => item.kind === 'alerte' || item.kind === 'compte_rendu'
  const others = circulations.filter((item) => !derived(item))
  const previous = circulations.filter(derived)
  const unchanged =
    previous.length === next.length &&
    next.every((item) => {
      const found = previous.find((alerte) => alerte.sourceKey === item.sourceKey)
      return Boolean(found && found.titre === item.titre && found.description === item.description)
    })
  if (unchanged) return

  const etats = new Map(
    previous.map((item) => [
      item.sourceKey,
      { luPar: item.luPar, masquePar: item.masquePar ?? [] },
    ]),
  )
  circulations = [
    ...next.map((item) => {
      const etat = etats.get(item.sourceKey)
      return {
        ...item,
        luPar: etat?.luPar ?? item.luPar,
        masquePar: etat?.masquePar ?? item.masquePar ?? [],
      }
    }),
    ...others,
  ]
  emit()
}

export function snapshotCirculations() {
  return structuredClone(circulations)
}

export function replaceCirculations(next: Circulation[]) {
  circulations = structuredClone(next)
  emit()
}

export function resetCirculations() {
  circulations = []
  emit()
}
