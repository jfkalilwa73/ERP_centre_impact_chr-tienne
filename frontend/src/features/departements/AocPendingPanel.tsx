import { Alert } from '@/components/ui/Alert'

export function AocPendingPanel({
  titre,
  description,
}: {
  titre: string
  description: string
}) {
  return (
    <Alert variant="warning" title={`${titre} en attente de l’API AOC`}>
      {description}
    </Alert>
  )
}
