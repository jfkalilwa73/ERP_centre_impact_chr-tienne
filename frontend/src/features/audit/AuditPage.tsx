import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { ChargementCentre } from '@/components/ui/Chargement'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { useAuditLogs } from './hooks'
import { actionLabels, entiteTypeLabels, labelAction, labelEntiteType } from './labels'

const PAGE_SIZE = 20
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const ACTION_OPTIONS = Object.entries(actionLabels).sort((a, b) =>
  a[1].localeCompare(b[1], 'fr'),
)

type AuditFilters = {
  action: string
  entiteType: string
  compteEmail: string
  depuis: string
  jusqua: string
}

const EMPTY_FILTERS: AuditFilters = {
  action: '',
  entiteType: '',
  compteEmail: '',
  depuis: '',
  jusqua: '',
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

export function AuditPage() {
  const [draftFilters, setDraftFilters] = useState<AuditFilters>(EMPTY_FILTERS)
  const [activeFilters, setActiveFilters] = useState<AuditFilters>(EMPTY_FILTERS)
  const [filterError, setFilterError] = useState('')
  const [page, setPage] = useState(1)

  const listParams = useMemo(
    () => ({
      page,
      limit: PAGE_SIZE,
      action: activeFilters.action || undefined,
      entiteType: activeFilters.entiteType || undefined,
      compteEmail: activeFilters.compteEmail || undefined,
      depuis: activeFilters.depuis || undefined,
      jusqua: activeFilters.jusqua ? `${activeFilters.jusqua} 23:59:59.999999` : undefined,
    }),
    [activeFilters, page],
  )
  const logsQuery = useAuditLogs(listParams)

  const logs = logsQuery.data?.data ?? []
  const pagination = logsQuery.data?.pagination
  const totalPages = pagination ? Math.max(1, Math.ceil(pagination.total / pagination.limit)) : 1

  const handleSearch = (event: FormEvent) => {
    event.preventDefault()
    const filters = {
      ...draftFilters,
      action: draftFilters.action.trim(),
      compteEmail: draftFilters.compteEmail.trim(),
    }

    if (filters.depuis && filters.jusqua && filters.jusqua < filters.depuis) {
      setFilterError("La date de fin doit être égale ou postérieure à la date de début.")
      return
    }
    if (filters.compteEmail && !EMAIL_PATTERN.test(filters.compteEmail)) {
      setFilterError("L'adresse e-mail du compte est invalide.")
      return
    }

    setFilterError('')
    setPage(1)
    setActiveFilters(filters)
  }

  const handleReset = () => {
    setDraftFilters(EMPTY_FILTERS)
    setActiveFilters(EMPTY_FILTERS)
    setFilterError('')
    setPage(1)
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Audit</h1>
        <p className="mt-1 text-sm text-slate-500">
          Consultation des traces : aucune écriture n'est possible depuis l'interface.
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div>
            <label htmlFor="audit-action" className="mb-1 block text-sm font-medium text-slate-700">
              Action
            </label>
            <Select
              id="audit-action"
              value={draftFilters.action}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, action: event.target.value }))
              }
            >
              <option value="">Toutes les actions</option>
              {ACTION_OPTIONS.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="audit-entity-type" className="mb-1 block text-sm font-medium text-slate-700">
              Type d’entité
            </label>
            <Select
              id="audit-entity-type"
              value={draftFilters.entiteType}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, entiteType: event.target.value }))
              }
            >
              <option value="">Tous les types</option>
              {Object.entries(entiteTypeLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="audit-account-email" className="mb-1 block text-sm font-medium text-slate-700">
              Compte (e-mail)
            </label>
            <Input
              id="audit-account-email"
              type="email"
              value={draftFilters.compteEmail}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, compteEmail: event.target.value }))
              }
              placeholder="ex. paul@eglise.org"
              maxLength={255}
            />
          </div>
          <div>
            <label htmlFor="audit-from" className="mb-1 block text-sm font-medium text-slate-700">
              Depuis le
            </label>
            <Input
              id="audit-from"
              type="date"
              value={draftFilters.depuis}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, depuis: event.target.value }))
              }
            />
          </div>
          <div>
            <label htmlFor="audit-to" className="mb-1 block text-sm font-medium text-slate-700">
              Jusqu’au
            </label>
            <Input
              id="audit-to"
              type="date"
              value={draftFilters.jusqua}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, jusqua: event.target.value }))
              }
            />
          </div>
        </div>
        {filterError && (
          <Alert variant="error" title="Critères de filtre invalides">
            {filterError}
          </Alert>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={handleReset}>
            Réinitialiser
          </Button>
          <Button type="submit" variant="secondary">
            Filtrer
          </Button>
        </div>
      </form>

      {logsQuery.isError && (
        <Alert variant="error" title="Impossible de charger l'audit">
          {logsQuery.error.message}
        </Alert>
      )}

      {logsQuery.isLoading && <ChargementCentre label="Chargement des traces…" />}

      {logsQuery.isSuccess && logs.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <p className="font-medium text-slate-900">Aucune trace</p>
          <p className="mt-1 text-sm text-slate-500">
            {Object.values(activeFilters).some(Boolean)
              ? 'Aucun résultat pour ces critères.'
              : "Aucune trace n'a encore été enregistrée."}
          </p>
        </div>
      )}

      {logs.length > 0 && (
        <>
          <p className="text-xs text-slate-500 sm:hidden">
            Faites glisser le tableau horizontalement pour voir toutes les colonnes.
          </p>
          <div
            className="overflow-x-auto overscroll-x-contain rounded-xl border border-slate-200 bg-white"
            role="region"
            aria-label="Liste des traces d'audit, défilement horizontal possible"
            tabIndex={0}
          >
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Entité</th>
                  <th className="px-4 py-3 font-medium">IP</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.idAudit} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {formatDateTime(log.dateAction)}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/audit/${log.idAudit}`}
                        className="font-medium text-brand-700 hover:text-brand-800"
                      >
                        {labelAction(log.action)}
                      </Link>
                      {log.libelleCompte && (
                        <p className="text-xs text-slate-500">par {log.libelleCompte}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {log.libelleEntite ?? labelEntiteType(log.entiteType)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-slate-500">
                      {log.adresseIp ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination && pagination.total > PAGE_SIZE && (
            <div className="flex items-center justify-between text-sm text-slate-500">
              <p>
                {pagination.total} trace{pagination.total > 1 ? 's' : ''} · page {pagination.page} /{' '}
                {totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Précédent
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Suivant
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
