import type { ReactNode } from 'react'
import { Alert } from '@/components/ui/Alert'
import { usePilotageSyncStatus } from './status'

export function PilotageSyncGate({ children }: { children: ReactNode }) {
  const status = usePilotageSyncStatus()

  if (status.state === 'loading') {
    return <Alert title="Chargement des données AOC">Les activités, budgets et rapports sont en cours de lecture depuis la base de données.</Alert>
  }

  if (status.state === 'error') {
    return (
      <Alert variant="error" title="Données AOC indisponibles">
        {status.message ?? 'La synchronisation avec le serveur a échoué.'} Les commandes sont masquées jusqu’au rétablissement de la connexion.
      </Alert>
    )
  }

  if (status.state === 'idle') {
    return <Alert variant="error" title="Synchronisation AOC inactive">Ces données ne peuvent pas être lues ni enregistrées dans la base de données pour cette session.</Alert>
  }

  return (
    <>
      {status.state === 'saving' && (
        <Alert title="Enregistrement en cours dans AOC">Les actions seront confirmées après la réponse du serveur.</Alert>
      )}
      {children}
    </>
  )
}
