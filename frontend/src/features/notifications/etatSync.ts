import { api } from '@/lib/apiClient'
import { PERMISSIONS } from '@/lib/permissions'
import { currentUser } from '@/lib/writeAccess'
import {
  appliquerEtatNotifications,
  listCirculations,
  subscribeCirculations,
} from './circulation'
import {
  appliquerEtatDemandes,
  listDemandes,
  subscribeDemandes,
} from './store'

type EtatNotifications = {
  lus: string[]
  masques: string[]
}

let actif = false
let pret = false
let envoye = ''
let lus = new Set<string>()
let masques = new Set<string>()
let timer: ReturnType<typeof setTimeout> | undefined
let arreterCirculations: (() => void) | undefined
let arreterDemandes: (() => void) | undefined

function estAdmin() {
  const user = currentUser()
  return Boolean(
    user?.permissions?.includes(PERMISSIONS.COMPTES_CREATE) &&
      user?.permissions?.includes(PERMISSIONS.ROLES_MANAGE),
  )
}

function clesCourantes(): EtatNotifications {
  const idPersonne = currentUser()?.personne.idPersonne
  if (!idPersonne) return clesCourantesDepuisServeur()
  const admin = estAdmin()
  const lusCourants = new Set<string>(lus)
  const masquesCourants = new Set<string>(masques)

  listCirculations().forEach((item) => {
    const cle = `c:${item.sourceKey ?? item.id}`
    if (item.luPar.includes(idPersonne)) lusCourants.add(cle)
    if (item.masquePar?.includes(idPersonne)) masquesCourants.add(cle)
  })
  listDemandes().forEach((demande) => {
    const cle = `d:${demande.id}`
    const lu = admin
      ? demande.luAdmin
      : demande.idDemandeur === idPersonne && demande.luDemandeur
    if (lu) lusCourants.add(cle)
    if (demande.masquePar?.includes(idPersonne)) masquesCourants.add(cle)
  })

  return { lus: [...lusCourants].sort(), masques: [...masquesCourants].sort() }
}

export function reappliquerEtatNotifications() {
  const idPersonne = currentUser()?.personne.idPersonne
  if (!idPersonne) return
  appliquerEtatNotifications(idPersonne, lus, masques)
  appliquerEtatDemandes(idPersonne, estAdmin(), lus, masques)
}

async function chargerEtat() {
  try {
    const { data } = await api.get<{ data: EtatNotifications }>('/notifications/etat')
    lus = new Set(data.data?.lus ?? [])
    masques = new Set(data.data?.masques ?? [])
    envoye = JSON.stringify(clesCourantesDepuisServeur())
    reappliquerEtatNotifications()
  } catch {
    // État indisponible : les notifications restent gérées localement.
  } finally {
    pret = true
  }
}

function clesCourantesDepuisServeur(): EtatNotifications {
  return { lus: [...lus].sort(), masques: [...masques].sort() }
}

async function envoyerEtat() {
  if (!pret) return
  const courant = clesCourantes()
  const payload = JSON.stringify(courant)
  if (payload === envoye) return
  try {
    await api.put('/notifications/etat', courant)
    envoye = payload
  } catch {
    // Nouvelle tentative à la prochaine modification.
  }
}

function planifierEnvoi() {
  if (!actif) return
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    void envoyerEtat()
  }, 800)
}

export function startEtatNotifications() {
  if (actif) return () => {}
  actif = true
  pret = false
  envoye = ''
  lus = new Set()
  masques = new Set()
  void chargerEtat()

  const onChange = () => planifierEnvoi()
  arreterCirculations = subscribeCirculations(onChange)
  arreterDemandes = subscribeDemandes(onChange)

  return () => {
    actif = false
    pret = false
    if (timer) clearTimeout(timer)
    arreterCirculations?.()
    arreterDemandes?.()
    arreterCirculations = undefined
    arreterDemandes = undefined
  }
}
