const abonnes = new Set<() => void>()

/** L’API AOC de configuration du parcours d’intégration n’est pas encore disponible. */
export const configurationIntegrationAocDisponible = false

export function getDepartementIntegrationId(): string | null {
  return null
}

export function subscribeDepartementIntegration(abonne: () => void) {
  abonnes.add(abonne)
  return () => abonnes.delete(abonne)
}

export function setDepartementIntegrationId(_id: string | null) {
  // Aucun réglage métier n’est écrit dans le navigateur en attendant l’API AOC.
}

export function getDepartementGestionPersonnes(): { id: string; nom: string } | null {
  return null
}

export function setDepartementGestionPersonnes(_departement: { id: string; nom: string } | null) {
  // Aucun réglage métier n’est écrit dans le navigateur en attendant l’API AOC.
}
