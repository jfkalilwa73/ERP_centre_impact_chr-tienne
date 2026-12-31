import { api } from '@/lib/apiClient'
import { ApiError } from '@/lib/apiError'
import {
  getActivitesVersion,
  replaceActivites,
  snapshotActivites,
  subscribeActivites,
} from '@/features/departements/activites'
import {
  getBudgetVersion,
  replaceBudget,
  snapshotBudget,
  subscribeBudget,
  type BudgetSnapshot,
} from '@/features/departements/budget'
import {
  getDecisionsVersion,
  replaceDecisions,
  snapshotDecisions,
  subscribeDecisions,
  type Decision,
} from '@/features/departements/decisions'
import {
  getEquipeVersion,
  replaceEquipe,
  snapshotEquipe,
  subscribeEquipe,
} from '@/features/departements/equipe'
import {
  getIntegrationVersion,
  replaceIntegration,
  resetIntegration,
  snapshotIntegration,
  subscribeIntegration,
  type EtatIntegration,
} from '@/features/departements/integration'
import {
  getProjetsVersion,
  replaceProjets,
  snapshotProjets,
  subscribeProjets,
  type Projet,
  type Risque,
} from '@/features/departements/projets'
import {
  getRapportsVersion,
  replaceRapports,
  snapshotRapports,
  subscribeRapports,
  type Objectif,
  type PlanAction,
  type Rapport,
} from '@/features/departements/rapports'
import {
  getActivitesFamilleVersion,
  replaceActivitesFamille,
  snapshotActivitesFamille,
  subscribeActivitesFamille,
} from '@/features/familles/activites'
import {
  getCirculationsVersion,
  replaceCirculations,
  snapshotCirculations,
  subscribeCirculations,
  type Circulation,
} from '@/features/notifications/circulation'
import {
  getDemandesVersion,
  replaceDemandes,
  snapshotDemandes,
  subscribeDemandes,
  type DemandeSuperviseur,
} from '@/features/notifications/store'
import {
  reappliquerEtatNotifications,
  startEtatNotifications,
} from '@/features/notifications/etatSync'
import type { Activite } from '@/features/departements/activites'
import type { CreneauBenevole, FicheEquipe } from '@/features/departements/equipe'

export type PilotageSnapshot = {
  activites?: Record<string, Activite[]>
  activitesFamille?: Record<string, Activite[]>
  budget?: BudgetSnapshot
  objectifs?: Record<string, Objectif[]>
  plans?: Record<string, PlanAction[]>
  rapports?: Rapport[]
  projets?: Projet[]
  risques?: Risque[]
  decisions?: Decision[]
  equipe?: { fiches?: Record<string, FicheEquipe[]>; creneaux?: Record<string, CreneauBenevole[]> }
  integration?: EtatIntegration
  circulations?: Circulation[]
  demandes?: DemandeSuperviseur[]
  meta?: { seeded?: boolean }
}

export function shouldSyncPilotage() {
  return import.meta.env.MODE !== 'test' && import.meta.env.VITE_USE_MOCKS !== 'true'
}

export type PilotageSyncStatus = {
  state: 'idle' | 'loading' | 'saving' | 'synced' | 'error'
  message?: string
  userId?: string | null
}

let activeUserId: string | null = null
let pilotageSyncStatus: PilotageSyncStatus = { state: 'idle', userId: null }
const abonnementsPilotage: Array<() => void> = []

export function getPilotageSyncStatus() {
  return pilotageSyncStatus
}

export function subscribePilotageSyncStatus(abonne: () => void) {
  abonnementsPilotage.push(abonne)
  return () => {
    const index = abonnementsPilotage.indexOf(abonne)
    if (index >= 0) abonnementsPilotage.splice(index, 1)
  }
}

function publierEtatPilotage(status: PilotageSyncStatus) {
  const next = { ...status, userId: activeUserId }
  if (
    pilotageSyncStatus.state === next.state &&
    pilotageSyncStatus.message === next.message &&
    pilotageSyncStatus.userId === next.userId
  ) return
  pilotageSyncStatus = next
  abonnementsPilotage.forEach((abonne) => abonne())
}

function messageErreurPilotage(error: unknown) {
  if (error instanceof ApiError && error.status === 0) return error.message
  if (error instanceof ApiError && error.status === 401) return 'Votre session a expiré. Reconnectez-vous pour actualiser le tableau de bord.'
  if (error instanceof ApiError && error.status === 403) return 'Votre compte ne peut pas consulter ou enregistrer les données du tableau de bord.'
  return 'Les données du tableau de bord n’ont pas pu être synchronisées avec le serveur.'
}

const MARQUEURS_DEMONSTRATION = [
  'act-louange-culte',
  'act-accueil-3',
  'act-batisseurs-1',
  'dep-louange-2',
  'Présence faible : Daniel KASONGO',
  'Compte rendu à produire : Briefing de rentrée',
]

export function contientJeuDemonstration(remote: PilotageSnapshot) {
  const brut = JSON.stringify(remote)
  return MARQUEURS_DEMONSTRATION.some((marqueur) => brut.includes(marqueur))
}

function revision() {
  return [
    getActivitesVersion(),
    getActivitesFamilleVersion(),
    getBudgetVersion(),
    getRapportsVersion(),
    getProjetsVersion(),
    getDecisionsVersion(),
    getEquipeVersion(),
    getIntegrationVersion(),
    getCirculationsVersion(),
    getDemandesVersion(),
  ].join(':')
}

function asRecord<T>(value: unknown): Record<string, T> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as Record<string, T>
}

function identityOf(item: unknown) {
  if (item && typeof item === 'object' && !Array.isArray(item)) {
    const record = item as Record<string, unknown>
    for (const key of ['id', 'reference', 'code']) {
      if (typeof record[key] === 'string' || typeof record[key] === 'number') return `${key}:${record[key]}`
    }
  }
  return JSON.stringify(item)
}

function mergeValeurs(remote: unknown, local: unknown): unknown {
  if (Array.isArray(remote) && Array.isArray(local)) {
    const items = new Map(remote.map((item) => [identityOf(item), item]))
    for (const item of local) {
      const key = identityOf(item)
      items.set(key, items.has(key) ? mergeValeurs(items.get(key), item) : item)
    }
    return [...items.values()]
  }
  if (
    remote && local &&
    typeof remote === 'object' && typeof local === 'object' &&
    !Array.isArray(remote) && !Array.isArray(local)
  ) {
    const merged: Record<string, unknown> = { ...(remote as Record<string, unknown>) }
    for (const [key, value] of Object.entries(local as Record<string, unknown>)) {
      merged[key] = key in merged ? mergeValeurs(merged[key], value) : value
    }
    return merged
  }
  return local === undefined ? remote : local
}

function mergePilotage(remote: PilotageSnapshot, local: PilotageSnapshot): PilotageSnapshot {
  return mergeValeurs(remote, local) as PilotageSnapshot
}

function viderPilotageLocal() {
  applyingRemote = true
  try {
    replaceActivites({})
    replaceActivitesFamille({})
    replaceBudget({ enveloppes: {}, depenses: {}, rentrees: {} })
    replaceRapports({ objectifs: {}, plans: {}, rapports: [] })
    replaceProjets({ projets: [], risques: [] })
    replaceDecisions([])
    replaceEquipe({ fiches: {}, creneaux: {} })
    resetIntegration()
    replaceCirculations([])
    replaceDemandes([])
    appliedRevision = revision()
  } finally {
    applyingRemote = false
  }
}

export function dumpPilotage(): PilotageSnapshot {
  const rapports = snapshotRapports()
  const projets = snapshotProjets()
  return {
    activites: snapshotActivites(),
    activitesFamille: snapshotActivitesFamille(),
    budget: snapshotBudget(),
    objectifs: rapports.objectifs,
    plans: rapports.plans,
    rapports: rapports.rapports,
    projets: projets.projets,
    risques: projets.risques,
    decisions: snapshotDecisions(),
    equipe: snapshotEquipe(),
    integration: snapshotIntegration(),
    circulations: snapshotCirculations(),
    demandes: snapshotDemandes(),
  }
}

function applyPilotage(remote: PilotageSnapshot) {
  if ('activites' in remote) replaceActivites(asRecord(remote.activites))
  if ('activitesFamille' in remote) replaceActivitesFamille(asRecord(remote.activitesFamille))
  if (remote.budget && typeof remote.budget === 'object') {
    replaceBudget({
      enveloppes: asRecord(remote.budget.enveloppes),
      depenses: asRecord(remote.budget.depenses),
      rentrees: asRecord(remote.budget.rentrees),
    })
  }
  if ('objectifs' in remote || 'plans' in remote || 'rapports' in remote) {
    replaceRapports({
      objectifs: asRecord(remote.objectifs),
      plans: asRecord(remote.plans),
      rapports: Array.isArray(remote.rapports) ? remote.rapports : [],
    })
  }
  if (Array.isArray(remote.projets) || Array.isArray(remote.risques)) {
    replaceProjets({
      projets: Array.isArray(remote.projets) ? remote.projets : undefined,
      risques: Array.isArray(remote.risques) ? remote.risques : undefined,
    })
  }
  if (Array.isArray(remote.decisions)) replaceDecisions(remote.decisions)
  if (remote.equipe && typeof remote.equipe === 'object') {
    replaceEquipe({
      fiches: asRecord(remote.equipe.fiches),
      creneaux: asRecord(remote.equipe.creneaux),
    })
  }
  if ('integration' in remote && remote.integration && typeof remote.integration === 'object') {
    replaceIntegration(remote.integration)
  }
  if (Array.isArray(remote.circulations)) replaceCirculations(remote.circulations)
  if (Array.isArray(remote.demandes)) replaceDemandes(remote.demandes)
}

async function lirePilotage() {
  const { data } = await api.get<{ data: PilotageSnapshot }>('/pilotage')
  return data.data
}

async function ecrirePilotage(snapshot: PilotageSnapshot) {
  const { data } = await api.put<{ data: PilotageSnapshot }>('/pilotage', snapshot)
  return data.data
}

let activeId = 0
let appliedRevision = ''
let applyingRemote = false
let canWrite = true
let ecritureInterdite = false
let timer: ReturnType<typeof setTimeout> | undefined
let flushEnCours: Promise<boolean> | undefined

/** Force l'enregistrement AOC du snapshot courant avant de confirmer une action à l'utilisateur. */
export function enregistrerPilotageMaintenant(): Promise<boolean> {
  if (import.meta.env.MODE === 'test') return Promise.resolve(true)
  if (!shouldSyncPilotage() || !activeId || !canWrite) return Promise.resolve(false)
  if (timer) clearTimeout(timer)
  const id = activeId
  if (applyingRemote) {
    return new Promise<boolean>((resolve) => {
      setTimeout(() => resolve(flush(id)), 100)
    })
  }
  return flush(id)
}

export function startPilotageSync(userId: string) {
  if (!shouldSyncPilotage()) {
    publierEtatPilotage({ state: 'idle' })
    return () => {}
  }

  const id = ++activeId
  activeUserId = userId
  canWrite = false
  ecritureInterdite = false
  publierEtatPilotage({ state: 'loading' })
  viderPilotageLocal()
  appliedRevision = revision()

  const schedule = () => {
    if (applyingRemote || !canWrite || activeId !== id) return
    publierEtatPilotage({ state: 'saving' })
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      void flush(id)
    }, 800)
  }

  const stops = [
    subscribeActivites(schedule),
    subscribeActivitesFamille(schedule),
    subscribeBudget(schedule),
    subscribeRapports(schedule),
    subscribeProjets(schedule),
    subscribeDecisions(schedule),
    subscribeEquipe(schedule),
    subscribeIntegration(schedule),
    subscribeCirculations(schedule),
    subscribeDemandes(schedule),
  ]
  const arreterEtatNotifications = startEtatNotifications()

  const onFocus = () => {
    void pull(id)
  }
  window.addEventListener('focus', onFocus)
  void pull(id)

  return () => {
    if (activeId === id) {
      activeId = 0
      activeUserId = null
      canWrite = false
      viderPilotageLocal()
      publierEtatPilotage({ state: 'idle', userId: null })
    }
    if (timer) clearTimeout(timer)
    stops.forEach((stop) => stop())
    arreterEtatNotifications()
    window.removeEventListener('focus', onFocus)
  }
}

async function pull(id: number) {
  if (activeId !== id) return
  let remote: PilotageSnapshot
  try {
    remote = await lirePilotage()
  } catch (error) {
    if (activeId !== id) return
    canWrite = false
    publierEtatPilotage({ state: 'error', message: messageErreurPilotage(error) })
    return
  }
  if (activeId !== id) return

  if (contientJeuDemonstration(remote)) {
    canWrite = false
    publierEtatPilotage({
      state: 'error',
      message: 'Des données de démonstration ont été détectées. La synchronisation est suspendue pour protéger les données enregistrées.',
    })
    return
  }

  const modificationsEnAttente = revision() !== appliedRevision
  const snapshotLocal = modificationsEnAttente ? dumpPilotage() : undefined
  const snapshotAAppliquer = modificationsEnAttente && snapshotLocal
    ? mergePilotage(remote, snapshotLocal)
    : remote
  applyingRemote = true
  try {
    applyPilotage(snapshotAAppliquer)
    reappliquerEtatNotifications()
    appliedRevision = revision()
  } catch (error) {
    canWrite = false
    publierEtatPilotage({ state: 'error', message: messageErreurPilotage(error) })
    return
  } finally {
    applyingRemote = false
  }
  canWrite = !ecritureInterdite
  publierEtatPilotage({
    state: modificationsEnAttente && !ecritureInterdite ? 'saving' : 'synced',
  })
  if (modificationsEnAttente && !ecritureInterdite) scheduleMissed(id)
}

function scheduleMissed(id: number) {
  if (applyingRemote || !canWrite || activeId !== id) return
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    void flush(id)
  }, 800)
}

async function flush(id: number): Promise<boolean> {
  if (!canWrite || activeId !== id || applyingRemote) return false
  if (flushEnCours) return flushEnCours

  const operation = (async () => {
    while (canWrite && activeId === id && !applyingRemote) {
      const before = revision()
      try {
        await ecrirePilotage(dumpPilotage())
      } catch (error) {
        if (activeId !== id) return false
        if (error instanceof ApiError && error.status === 403) {
          canWrite = false
          ecritureInterdite = true
          publierEtatPilotage({ state: 'synced' })
          return false
        }
        if (error instanceof ApiError && (error.status === 401)) {
          canWrite = false
        }
        publierEtatPilotage({ state: 'error', message: messageErreurPilotage(error) })
        return false
      }
      if (activeId !== id) return false
      if (revision() === before) {
        appliedRevision = before
        if (timer) {
          clearTimeout(timer)
          timer = undefined
        }
        publierEtatPilotage({ state: 'synced' })
        return true
      }
      publierEtatPilotage({ state: 'saving' })
    }
    return false
  })()

  flushEnCours = operation
  try {
    return await operation
  } finally {
    if (flushEnCours === operation) flushEnCours = undefined
  }
}

if (shouldSyncPilotage()) {
  viderPilotageLocal()
}
