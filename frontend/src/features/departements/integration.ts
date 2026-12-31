import { clampText, canMutateUnite } from '@/lib/writeAccess'
import { PERMISSIONS } from '@/lib/permissions'

export type ConfigurationIntegration = {
  idDepartementIntegration: string | null
  idDepartementGestionPersonnes: string | null
}

export type NouvelAccueilli = {
  id: string
  idFamilleDisciple: string
  nomFamille: string
  prenom: string
  nom: string
  postnom: string
  dateNaissance: string
  sexe: string
  telephone: string
  adresse: string
  dateAccueil: string
  commentaire: string
  idDepartementIntegration: string
  nomDepartementIntegration: string
  adhesionConfirmee: boolean
  admis?: boolean
}

export type EtatIntegration = {
  configuration: ConfigurationIntegration
  accueils: NouvelAccueilli[]
}

const CONFIGURATION_VIDE: ConfigurationIntegration = {
  idDepartementIntegration: null,
  idDepartementGestionPersonnes: null,
}

type EtatStore = {
  etat: EtatIntegration
  listeners: Set<() => void>
  version: number
}

// Vite HMR peut charger ce module plusieurs fois (URLs ?t= distinctes) :
// l'état est donc ancré sur globalThis pour rester partagé entre instances.
const STORE_KEY = Symbol.for('icc.departement.integration')
const store = ((globalThis as Record<symbol, EtatStore | undefined>)[STORE_KEY] ??= {
  etat: { configuration: { ...CONFIGURATION_VIDE }, accueils: [] },
  listeners: new Set<() => void>(),
  version: 0,
})

function emit() {
  store.version += 1
  store.listeners.forEach((listener) => listener())
}

export function subscribeIntegration(listener: () => void) {
  store.listeners.add(listener)
  return () => {
    store.listeners.delete(listener)
  }
}

export function getIntegrationVersion() {
  return store.version
}

export function snapshotIntegration(): EtatIntegration {
  return structuredClone(store.etat)
}

export function replaceIntegration(next: Partial<EtatIntegration>) {
  store.etat = {
    configuration: { ...CONFIGURATION_VIDE, ...(next.configuration ?? store.etat.configuration) },
    accueils: Array.isArray(next.accueils) ? next.accueils.map((item) => ({ ...item })) : store.etat.accueils,
  }
  emit()
}

export function resetIntegration() {
  store.etat = { configuration: { ...CONFIGURATION_VIDE }, accueils: [] }
  emit()
}

export function getConfigurationIntegration() {
  return { ...store.etat.configuration }
}

export function setConfigurationIntegration(patch: Partial<ConfigurationIntegration>) {
  if (!canMutateUnite('', [PERMISSIONS.DEPARTEMENTS_UPDATE])) return
  store.etat = {
    ...store.etat,
    configuration: { ...store.etat.configuration, ...patch },
  }
  emit()
}

export function listerAccueillis(idDepartementIntegration?: string) {
  return store.etat.accueils
    .filter((item) => !idDepartementIntegration || item.idDepartementIntegration === idDepartementIntegration)
    .map((item) => ({ ...item }))
}

export function enregistrerAccueilli(input: Omit<NouvelAccueilli, 'id' | 'adhesionConfirmee'>) {
  if (!canMutateUnite(input.idDepartementIntegration, [PERMISSIONS.EQUIPES_MANAGE, PERMISSIONS.DEPARTEMENTS_UPDATE])) {
    return undefined
  }
  const entry: NouvelAccueilli = {
    ...input,
    prenom: clampText(input.prenom, 100),
    nom: clampText(input.nom, 100),
    postnom: clampText(input.postnom, 100),
    dateNaissance: input.dateNaissance.trim(),
    sexe: input.sexe.trim(),
    telephone: clampText(input.telephone, 20),
    adresse: clampText(input.adresse, 255),
    commentaire: clampText(input.commentaire, 500),
    nomFamille: clampText(input.nomFamille),
    nomDepartementIntegration: clampText(input.nomDepartementIntegration),
    id: crypto.randomUUID(),
    adhesionConfirmee: false,
  }
  store.etat = { ...store.etat, accueils: [entry, ...store.etat.accueils] }
  emit()
  return { ...entry }
}

export function supprimerAccueilli(id: string, idDepartementIntegration: string) {
  if (!canMutateUnite(idDepartementIntegration, [PERMISSIONS.EQUIPES_MANAGE, PERMISSIONS.DEPARTEMENTS_UPDATE])) {
    return false
  }
  store.etat = {
    ...store.etat,
    accueils: store.etat.accueils.filter((item) => item.id !== id),
  }
  emit()
  return true
}

export function marquerAccueilliAdmis(id: string) {
  store.etat = {
    ...store.etat,
    accueils: store.etat.accueils.map((item) => (item.id === id ? { ...item, admis: true } : item)),
  }
  emit()
}
