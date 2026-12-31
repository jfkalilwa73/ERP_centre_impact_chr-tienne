import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { listFamillesDisciples } from '@/features/familles-disciples/api'
import { enregistrerPilotageMaintenant, shouldSyncPilotage } from '@/features/pilotage/sync'
import { PERMISSIONS } from '@/lib/permissions'
import { useHasPermission } from '@/stores/authStore'
import {
  enregistrerAccueilli,
  getConfigurationIntegration,
  getIntegrationVersion,
  listerAccueillis,
  setConfigurationIntegration,
  subscribeIntegration,
  supprimerAccueilli,
  type NouvelAccueilli,
} from './integration'

function dateKinshasa() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Kinshasa', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

export function IntegrationAccueilPanel({
  departementId,
  departementNom,
  canConfigure,
  canEnregistrer,
}: {
  departementId: string
  departementNom: string
  canConfigure: boolean
  canEnregistrer: boolean
}) {
  useSyncExternalStore(subscribeIntegration, getIntegrationVersion, getIntegrationVersion)
  const configuration = getConfigurationIntegration()
  const estDepartementIntegration = configuration.idDepartementIntegration === departementId
  const estDepartementGestionPersonnes = configuration.idDepartementGestionPersonnes === departementId
  const peutLireDisciples = useHasPermission(PERMISSIONS.DISCIPLES_READ)
  const peutAccueillir = useHasPermission(PERMISSIONS.DISCIPLES_ACCUEILLIR)
  const peutListerFamilles = peutLireDisciples || peutAccueillir
  const famillesQuery = useQuery({
    queryKey: ['familles-disciples'],
    queryFn: listFamillesDisciples,
    enabled: peutListerFamilles,
  })
  const [familleId, setFamilleId] = useState('')
  const [nom, setNom] = useState('')
  const [prenom, setPrenom] = useState('')
  const [postnom, setPostnom] = useState('')
  const [dateNaissance, setDateNaissance] = useState('')
  const [sexe, setSexe] = useState('')
  const [telephone, setTelephone] = useState('')
  const [adresse, setAdresse] = useState('')
  const [dateAccueil] = useState(dateKinshasa)
  const [commentaire, setCommentaire] = useState('')
  const [erreur, setErreur] = useState('')
  const [enregistre, setEnregistre] = useState(false)
  const [accueilliASupprimer, setAccueilliASupprimer] = useState<NouvelAccueilli | null>(null)
  const [suppressionEnCours, setSuppressionEnCours] = useState(false)
  const familles = useMemo(
    () => famillesQuery.data?.data.filter((famille) => famille.statut === 'actif') ?? [],
    [famillesQuery.data],
  )
  const familleSelectionnee = familleId || familles[0]?.idFamilleDisciple || ''
  const accueils = listerAccueillis(departementId)

  if (!estDepartementIntegration && !canConfigure) return null

  async function enregistrer(event: FormEvent) {
    event.preventDefault()
    const famille = familles.find((item) => item.idFamilleDisciple === familleSelectionnee)
    if (!famille) return
    const cree = enregistrerAccueilli({
      idFamilleDisciple: famille.idFamilleDisciple,
      nomFamille: famille.nom,
      prenom: prenom.trim(),
      nom: nom.trim(),
      postnom: postnom.trim(),
      dateNaissance: dateNaissance.trim(),
      sexe: sexe.trim(),
      telephone: telephone.trim(),
      adresse: adresse.trim(),
      dateAccueil,
      commentaire: commentaire.trim(),
      idDepartementIntegration: departementId,
      nomDepartementIntegration: departementNom,
    })
    if (!cree) {
      setErreur('Votre compte ne peut pas enregistrer d’accueil pour le moment.')
      return
    }
    const synchronise = await enregistrerPilotageMaintenant()
    setNom('')
    setPrenom('')
    setPostnom('')
    setDateNaissance('')
    setSexe('')
    setTelephone('')
    setAdresse('')
    setCommentaire('')
    setErreur('')
    if (synchronise) {
      setEnregistre(true)
      window.setTimeout(() => setEnregistre(false), 4_000)
    } else if (shouldSyncPilotage()) {
      setErreur("L'accueil est conservé localement mais n'a pas pu être synchronisé avec le serveur. Vérifiez l'état de synchronisation avant de recharger la page.")
    }
  }

  async function supprimer() {
    const item = accueilliASupprimer
    if (!item || suppressionEnCours) return
    setSuppressionEnCours(true)
    const supprime = supprimerAccueilli(item.id, departementId)
    setAccueilliASupprimer(null)
    if (!supprime) {
      setErreur('Votre compte ne peut pas supprimer d’accueil pour le moment.')
      setSuppressionEnCours(false)
      return
    }
    const synchronise = await enregistrerPilotageMaintenant()
    setSuppressionEnCours(false)
    if (!synchronise && shouldSyncPilotage()) {
      setErreur("La suppression est conservée localement mais n'a pas pu être synchronisée avec le serveur. Vérifiez l'état de synchronisation avant de recharger la page.")
    }
  }

  return (
    <div className="mt-6 flex flex-col gap-5">
      {canConfigure && <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4">
          <h2 className="font-semibold text-slate-950">Rôles dans le parcours des nouveaux</h2>
          <p className="mt-1 text-sm text-slate-600">Attribuez ces fonctions à vos départements, quel que soit leur nom personnalisé.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-6">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              checked={estDepartementIntegration}
              onChange={(event) => {
                setConfigurationIntegration({
                  idDepartementIntegration: event.target.checked ? departementId : null,
                })
                void enregistrerPilotageMaintenant()
              }}
              className="size-4 rounded border-slate-300 text-brand-700"
            />
            Chargé de l’accueil et de l’Intégration
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              checked={estDepartementGestionPersonnes}
              onChange={(event) => {
                setConfigurationIntegration({
                  idDepartementGestionPersonnes: event.target.checked ? departementId : null,
                })
                void enregistrerPilotageMaintenant()
              }}
              className="size-4 rounded border-slate-300 text-brand-700"
            />
            Chargé de créer les fiches Personnes
          </label>
        </div>
      </section>}
      {estDepartementIntegration && <>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4">
          <h2 className="font-semibold text-slate-950">Nouveaux accueillis</h2>
          <p className="mt-1 text-sm text-slate-600">Saisissez les coordonnées recueillies par l’Intégration et transmettez la personne à la famille programmée pour son suivi.</p>
        </div>
        {erreur && <Alert variant="error" title="Accueil non enregistré">{erreur}</Alert>}
        {enregistre && <Alert variant="success" title="Accueil enregistré">La personne est inscrite au registre des nouveaux accueillis.</Alert>}
        {famillesQuery.isError && <Alert variant="error" title="Familles indisponibles">Impossible de charger les familles actives.</Alert>}
        {!peutListerFamilles && canEnregistrer && (
          <Alert variant="warning" title="Familles non accessibles">Votre compte ne peut pas charger la liste des familles de disciples.</Alert>
        )}
        {canEnregistrer ? (
        <form className="grid gap-4 md:grid-cols-2" onSubmit={enregistrer}>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">Nom<Input value={nom} onChange={(event) => setNom(event.target.value)} required maxLength={100} /></label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">Prénom<Input value={prenom} onChange={(event) => setPrenom(event.target.value)} required maxLength={100} /></label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">Postnom<Input value={postnom} onChange={(event) => setPostnom(event.target.value)} maxLength={100} /></label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">Date de naissance<Input type="date" value={dateNaissance} onChange={(event) => setDateNaissance(event.target.value)} /></label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">Sexe<Select value={sexe} onChange={(event) => setSexe(event.target.value)}>
            <option value="">Non précisé</option>
            <option value="M">Masculin</option>
            <option value="F">Féminin</option>
          </Select></label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">Téléphone<Input type="tel" value={telephone} onChange={(event) => setTelephone(event.target.value)} maxLength={20} placeholder="+243 …" /></label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800 md:col-span-2">Adresse<Input value={adresse} onChange={(event) => setAdresse(event.target.value)} maxLength={255} /></label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800 md:col-span-2">Famille programmée pour le suivi<Select value={familleSelectionnee} onChange={(event) => setFamilleId(event.target.value)} required disabled={familles.length === 0}>
            <option value="">Choisir une famille</option>
            {familles.map((famille) => <option key={famille.idFamilleDisciple} value={famille.idFamilleDisciple}>{famille.nom}</option>)}
          </Select></label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800 md:col-span-2">Note utile au suivi familial<textarea value={commentaire} onChange={(event) => setCommentaire(event.target.value)} maxLength={500} rows={3} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" placeholder="Disponibilités, point à reprendre avec la personne…" /></label>
          <div className="flex justify-end md:col-span-2"><Button type="submit" disabled={!familleSelectionnee || !prenom.trim() || !nom.trim()}>{`Transmettre à la famille`}</Button></div>
        </form>
        ) : (
          <p className="text-sm text-slate-600">Seuls les responsables de l’équipe peuvent enregistrer un nouvel accueilli.</p>
        )}
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-950">Registre des accueils transmis</h2>
        {accueils.length === 0 ? <p className="mt-3 text-sm text-slate-600">Aucun nouvel accueilli transmis pour le moment.</p> : <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] table-fixed text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="w-[24%] px-4 py-3 font-semibold">Accueilli</th>
                <th scope="col" className="w-[15%] px-4 py-3 font-semibold">Téléphone</th>
                <th scope="col" className="w-[13%] px-4 py-3 font-semibold">Accueil le</th>
                <th scope="col" className="w-[20%] px-4 py-3 font-semibold">Famille</th>
                <th scope="col" className="w-[18%] px-4 py-3 font-semibold">Statut</th>
                <th scope="col" className="w-[10%] px-4 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accueils.map((item) => <tr key={item.id}>
                <td className="px-4 py-3 font-medium text-slate-900">{item.prenom} {item.nom}{item.postnom ? ` ${item.postnom}` : ''}</td>
                <td className="px-4 py-3 text-slate-600">{item.telephone || '—'}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">{item.dateAccueil}</td>
                <td className="px-4 py-3 text-slate-600">{item.nomFamille}</td>
                <td className="px-4 py-3"><span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${item.adhesionConfirmee ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>{item.adhesionConfirmee ? 'Adhésion confirmée · fiche à créer' : 'Suivi familial en cours'}</span></td>
                <td className="px-4 py-3 text-right">
                  {canEnregistrer && <Button type="button" size="sm" variant="secondary" aria-label={`Supprimer ${item.prenom} ${item.nom} du registre`} onClick={() => setAccueilliASupprimer(item)}>
                    <Trash2 className="size-4" />Supprimer
                  </Button>}
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>}
      </section>
      <Dialog open={Boolean(accueilliASupprimer)} onOpenChange={(open) => { if (!open) setAccueilliASupprimer(null) }}>
        <DialogContent
          title="Supprimer cet accueil ?"
          description={`${accueilliASupprimer ? `${accueilliASupprimer.prenom} ${accueilliASupprimer.nom}` : 'Cette personne'} sera retiré${accueilliASupprimer ? '' : 'e'} du registre des accueils transmis. La suppression est synchronisée avec le serveur.`}
        >
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAccueilliASupprimer(null)}>Annuler</Button>
            <Button type="button" isLoading={suppressionEnCours} onClick={() => void supprimer()}>
              <Trash2 className="size-4" />Supprimer
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      </>}
    </div>
  )
}
