import {
  enregistrerProgrammationFamilleDisciple,
  listProgrammationsFamillesDisciples,
  type ProgrammationFamilleDisciple,
} from './api'

const abonnesDate = new Set<() => void>()
const abonnesProgrammations = new Set<() => void>()
let dateCulte = dateLocale()
let versionProgrammations = 0
const programmations: Record<string, string> = {}
const detailsProgrammations: Record<string, ProgrammationFamilleDisciple> = {}

function dateLocale() {
  const date = new Date()
  const decalage = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - decalage).toISOString().slice(0, 10)
}

function cleDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function debutSemaineProgrammation(date: string) {
  const lundi = new Date(`${date.slice(0, 10)}T12:00:00`)
  lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7))
  return cleDate(lundi)
}

function notifierProgrammations() {
  versionProgrammations += 1
  abonnesProgrammations.forEach((abonne) => abonne())
}

/** Les programmations sont persistées dans l'API AOC; ce cache ne vit qu'en mémoire. */
export const programmationFamilleDisponible = true

export async function chargerProgrammationsFamilles(dateDebut: string, dateFin: string) {
  const debut = debutSemaineProgrammation(dateDebut)
  const fin = debutSemaineProgrammation(dateFin)
  const resultat = await listProgrammationsFamillesDisciples(debut, fin)
  for (const jour of Object.keys(programmations)) {
    if (jour >= debut && jour <= fin) {
      delete programmations[jour]
      delete detailsProgrammations[jour]
    }
  }
  for (const item of resultat) {
    programmations[item.semaineDebut] = item.familleId
    detailsProgrammations[item.semaineDebut] = item
  }
  notifierProgrammations()
  return resultat
}

export function getProgrammationsFamilles(): Record<string, string> {
  return programmations
}

export function getDetailsProgrammationsFamilles() {
  return detailsProgrammations
}

export function getFamilleProgrammee(date: string) {
  return programmations[debutSemaineProgrammation(date)] ?? ''
}

export function getDateProgrammationFamille(date: string) {
  const lundi = debutSemaineProgrammation(date)
  if (!programmations[lundi]) return ''
  const dimanche = new Date(`${lundi}T12:00:00`)
  dimanche.setDate(dimanche.getDate() + 6)
  return cleDate(dimanche)
}

export async function setFamilleProgrammee(lundi: string, familleId: string) {
  const cleSemaine = debutSemaineProgrammation(lundi)
  const result = await enregistrerProgrammationFamilleDisciple(cleSemaine, familleId || null)
  if (result) {
    programmations[cleSemaine] = result.familleId
    detailsProgrammations[cleSemaine] = result
  } else {
    delete programmations[cleSemaine]
    delete detailsProgrammations[cleSemaine]
  }
  notifierProgrammations()
  return true
}

export function getProgrammationsVersion() {
  return versionProgrammations
}

export function subscribeFamilleProgrammee(abonne: () => void) {
  abonnesProgrammations.add(abonne)
  return () => {
    abonnesProgrammations.delete(abonne)
  }
}

export function getDateChecklistCulte() {
  return dateCulte
}

export function subscribeDateChecklistCulte(abonne: () => void) {
  abonnesDate.add(abonne)
  return () => {
    abonnesDate.delete(abonne)
  }
}

export function setDateChecklistCulte(nouvelleDate: string) {
  if (!nouvelleDate || nouvelleDate === dateCulte) return
  dateCulte = nouvelleDate
  abonnesDate.forEach((abonne) => abonne())
}
