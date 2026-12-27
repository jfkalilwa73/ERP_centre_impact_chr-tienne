import { Alert } from '@/components/ui/Alert'

/** L’API AOC de configuration du parcours n’est pas disponible dans le contrat actuel. */
export function IntegrationAccueilPanel({
  departementNom,
  canConfigure,
}: {
  departementId: string
  departementNom: string
  canConfigure: boolean
}) {
  if (!canConfigure) return null

  return (
    <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4">
        <h2 className="font-semibold text-slate-950">Parcours d’intégration · {departementNom}</h2>
        <p className="mt-1 text-sm text-slate-600">
          Configuration des départements chargés de l’accueil et de la création des fiches Personnes.
        </p>
      </div>
      <Alert variant="warning" title="Configuration en attente de l’API AOC">
        Les rôles de département et le registre des nouveaux accueillis ne sont pas encore enregistrés dans AOC. Ils restent indisponibles ici afin de ne pas afficher une configuration temporaire ou des données perdues au rechargement.
      </Alert>
    </section>
  )
}
