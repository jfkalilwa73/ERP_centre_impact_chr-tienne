const abonnesDate = new Set<() => void>()
let dateCulte = dateLocale()

function dateLocale() {
  const date = new Date()
  const decalage = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - decalage).toISOString().slice(0, 10)
}

/** Les programmations des familles seront lues depuis AOC quand l'API sera disponible. */
export function getProgrammationsFamilles(): Record<string, string> {
  return {}
}

export function getProgrammationsVersion() {
  return 0
}

export function subscribeFamilleProgrammee(_abonne: () => void) {
  return () => {}
}

export function getDateChecklistCulte() {
  return dateCulte
}

export function subscribeDateChecklistCulte(abonne: () => void) {
  abonnesDate.add(abonne)
  return () => abonnesDate.delete(abonne)
}

export function setDateChecklistCulte(nouvelleDate: string) {
  if (!nouvelleDate || nouvelleDate === dateCulte) return
  dateCulte = nouvelleDate
  abonnesDate.forEach((abonne) => abonne())
}
