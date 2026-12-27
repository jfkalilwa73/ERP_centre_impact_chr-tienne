import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { Alert } from '@/components/ui/Alert'
import { ChargementCentre } from '@/components/ui/Chargement'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { useAuditLogs } from './hooks'
import { entiteTypeLabels, labelAction, labelEntiteType } from './labels'

const PAGE_SIZE = 20
const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

type AuditFilters = {
  action: string
  entiteType: string
  compteId: string
  entiteId: string
  depuis: string
  jusqua: string
}

const EMPTY_FILTERS: AuditFilters = {
  action: '',
  entiteType: '',
  compteId: '',
  entiteId: '',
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
      compteId: activeFilters.compteId || undefined,
      entiteId: activeFilters.entiteId || undefined,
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
      compteId: draftFilters.compteId.trim(),
      entiteId: draftFilters.entiteId.trim(),
    }

    if (filters.depuis && filters.jusqua && filters.jusqua < filters.depuis) {
      setFilterError("La date de fin doit être égale ou postérieure à la date de début.")
      return
    }
    if (filters.entiteId && !UUID_PATTERN.test(filters.entiteId)) {
      setFilterError("L’identifiant d’entité doit être un UUID valide.")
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
            <div className="relative">
              <Search
                className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-slate-400"
                aria-hidden="true"
              />
              <Input
                id="audit-action"
                value={draftFilters.action}
                onChange={(event) =>
                  setDraftFilters((current) => ({ ...current, action: event.target.value }))
                }
                placeholder="Ex. SITE_CREATED"
                maxLength={50}
                className="pl-9"
              />
            </div>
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
            <label htmlFor="audit-account-id" className="mb-1 block text-sm font-medium text-slate-700">
              Identifiant du compte
            </label>
            <Input
              id="audit-account-id"
              value={draftFilters.compteId}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, compteId: event.target.value }))
              }
              placeholder="ID du compte"
              maxLength={40}
            />
          </div>
          <div>
            <label htmlFor="audit-entity-id" className="mb-1 block text-sm font-medium text-slate-700">
              Identifiant de l’entité
            </label>
            <Input
              id="audit-entity-id"
              value={draftFilters.entiteId}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, entiteId: event.target.value }))
              }
              placeholder="UUID de l’entité"
              maxLength={36}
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
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="hidden px-4 py-3 font-medium sm:table-cell">Entité</th>
                  <th className="hidden px-4 py-3 font-medium lg:table-cell">IP</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.idAudit} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3 text-slate-600">{formatDateTime(log.dateAction)}</td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/audit/${log.idAudit}`}
                        className="font-medium text-brand-700 hover:text-brand-800"
                      >
                        {labelAction(log.action)}
                      </Link>
                      <p className="mt-0.5 font-mono text-xs text-slate-400">{log.action}</p>
                    </td>
                    <td className="hidden px-4 py-3 text-slate-600 sm:table-cell">
                      <p>{labelEntiteType(log.entiteType)}</p>
                      <p className="font-mono text-xs text-slate-400">{log.idEntite.slice(0, 8)}</p>
                    </td>
                    <td className="hidden px-4 py-3 font-mono text-xs text-slate-500 lg:table-cell">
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
