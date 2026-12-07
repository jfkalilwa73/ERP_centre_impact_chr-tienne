import { Alert } from '@/components/ui/Alert'

export function UnitPageAccessManager() {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-slate-900">Accès aux pages par unité</h2>
        <p className="mt-1 text-sm text-slate-500">
          Les permissions personnalisées doivent être enregistrées dans AOC et contrôlées par le
          backend avant de pouvoir être configurées ici.
        </p>
      </div>
      <Alert variant="warning" title="Configuration en attente du backend">
        Les réglages enregistrés dans un navigateur ne sont plus utilisés. JF et Bienvenu doivent
        ajouter la persistance AOC et les contrôles d’accès côté API avant l’activation de cette
        configuration.
      </Alert>
    </section>
  )
}
