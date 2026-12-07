import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'

const COULEURS_FAMILLES = ['#7c3aed', '#0284c7', '#059669', '#db2777', '#d97706', '#4f46e5', '#0f766e', '#c026d3']
const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

type ProgrammationAccueil = { date: string; familleId: string; familleNom: string }

function couleurFamille(id: string) {
  const hash = [...id].reduce((total, lettre) => total + lettre.charCodeAt(0), 0)
  return COULEURS_FAMILLES[hash % COULEURS_FAMILLES.length]
}

function cleDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function CalendrierLectureFamilles({ programmations }: { programmations: ProgrammationAccueil[] }) {
  const [mois, setMois] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12))
  const annee = mois.getFullYear()
  const numeroMois = mois.getMonth()
  const premierJour = new Date(annee, numeroMois, 1)
  const decalage = (premierJour.getDay() + 6) % 7
  const nombreJours = new Date(annee, numeroMois + 1, 0).getDate()
  const cases: (number | null)[] = [...Array<null>(decalage).fill(null), ...Array.from({ length: nombreJours }, (_, index) => index + 1)]
  while (cases.length % 7 !== 0) cases.push(null)
  const assignmentsParDate = new Map(programmations.map((item) => [item.date, item]))
  const programmationsDuMois = programmations.filter((item) => item.date.startsWith(`${annee}-${String(numeroMois + 1).padStart(2, '0')}-`))
  const famillesDuMois = [...new Map(programmationsDuMois.map((item) => [item.familleId, item])).values()]
  const libelleMois = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(mois)

  return (
    <section aria-label="Calendrier des familles programmées" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Familles programmées — <span className="capitalize">{libelleMois}</span></h2>
          <p className="mt-1 text-sm text-slate-600">Le point coloré indique la famille prévue pour le culte de cette semaine.</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button type="button" variant="secondary" size="sm" aria-label="Mois précédent" onClick={() => setMois((actuel) => new Date(actuel.getFullYear(), actuel.getMonth() - 1, 1, 12))}><ChevronLeft className="size-4" /></Button>
          <Button type="button" variant="secondary" size="sm" aria-label="Mois suivant" onClick={() => setMois((actuel) => new Date(actuel.getFullYear(), actuel.getMonth() + 1, 1, 12))}><ChevronRight className="size-4" /></Button>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-7 text-center text-xs text-slate-500">
        {JOURS.map((jour) => <div key={jour} className="py-2 font-medium uppercase">{jour}</div>)}
        {cases.map((jour, index) => {
          if (jour === null) return <div key={`vide-${index}`} className="h-12 border-t border-slate-100 sm:h-14" aria-hidden="true" />
          const date = cleDate(new Date(annee, numeroMois, jour, 12))
          const programmation = assignmentsParDate.get(date)
          return <div key={date} title={programmation ? `${programmation.familleNom} programmée cette semaine` : undefined} aria-label={programmation ? `${date} : ${programmation.familleNom} programmée` : date} className="flex h-12 flex-col items-center justify-center border-t border-slate-100 text-slate-800 sm:h-14">
            <span>{jour}</span>
            {programmation && <span className="mt-1 size-2 rounded-full" style={{ backgroundColor: couleurFamille(programmation.familleId) }} aria-hidden="true" />}
          </div>
        })}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
        {famillesDuMois.map((famille) => <li key={famille.familleId} className="flex items-center gap-2 text-xs text-slate-600"><span className="size-2 rounded-full" style={{ backgroundColor: couleurFamille(famille.familleId) }} aria-hidden="true" />{famille.familleNom}</li>)}
        {famillesDuMois.length === 0 && <li className="text-sm text-slate-500">Aucune famille programmée ce mois-ci.</li>}
      </ul>
    </section>
  )
}
