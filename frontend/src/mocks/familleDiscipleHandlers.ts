import { PERMISSIONS } from '@/lib/permissions'
import type { MockAccount } from './fixtures'
import {
  apiUrl,
  authenticate,
  delay,
  forbidden,
  http,
  HttpResponse,
  requirePermission,
  unauthenticated,
} from './http'

function canReadDisciples(account: MockAccount) {
  return (
    requirePermission(account, PERMISSIONS.DISCIPLES_READ) ||
    requirePermission(account, PERMISSIONS.DISCIPLES_ACCUEILLIR)
  )
}

function canReadDisciplesStrict(account: MockAccount) {
  return requirePermission(account, PERMISSIONS.DISCIPLES_READ)
}

export const familleDiscipleHandlers = [
  http.get(apiUrl('familles-disciples'), async ({ request }) => {
    await delay(150)

    const result = authenticate(request.headers.get('Authorization'))
    if (!result.authenticated) return unauthenticated('GET /familles-disciples', result.reason)
    if (!canReadDisciples(result.account)) return forbidden()

    return HttpResponse.json({
      data: [],
      pagination: { page: 1, limit: 20, total: 0 },
      modeSimulation: false,
    })
  }),

  http.get(apiUrl('familles-disciples/programmations'), async ({ request }) => {
    await delay(100)

    const result = authenticate(request.headers.get('Authorization'))
    if (!result.authenticated) return unauthenticated('GET /familles-disciples/programmations', result.reason)
    if (!canReadDisciplesStrict(result.account)) return forbidden()

    return HttpResponse.json({ data: [] })
  }),

  http.get(apiUrl('familles-disciples/:familleDiscipleId'), async ({ request }) => {
    await delay(100)

    const result = authenticate(request.headers.get('Authorization'))
    if (!result.authenticated) return unauthenticated('GET /familles-disciples/:id', result.reason)
    if (!canReadDisciplesStrict(result.account)) return forbidden()

    return HttpResponse.json({ message: 'Famille introuvable.' }, { status: 404 })
  }),

  http.get(apiUrl('personnes/:personneId/famille-disciple'), async ({ request }) => {
    await delay(100)

    const result = authenticate(request.headers.get('Authorization'))
    if (!result.authenticated) return unauthenticated('GET /personnes/:id/famille-disciple', result.reason)
    if (!canReadDisciplesStrict(result.account)) return forbidden()

    return HttpResponse.json(null)
  }),

  http.get(apiUrl('personnes/:personneId/famille-disciple-responsable'), async ({ request }) => {
    await delay(100)

    const result = authenticate(request.headers.get('Authorization'))
    if (!result.authenticated) return unauthenticated('GET /personnes/:id/famille-disciple-responsable', result.reason)
    if (!canReadDisciplesStrict(result.account)) return forbidden()

    return HttpResponse.json([])
  }),

  http.get(apiUrl('personnes/:personneId/familles-disciples'), async ({ request }) => {
    await delay(100)

    const result = authenticate(request.headers.get('Authorization'))
    if (!result.authenticated) return unauthenticated('GET /personnes/:id/familles-disciples', result.reason)
    if (!canReadDisciplesStrict(result.account)) return forbidden()

    return HttpResponse.json([])
  }),
]
