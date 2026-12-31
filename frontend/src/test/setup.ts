import { afterAll, afterEach, beforeAll, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { setupServer } from 'msw/node'
import { resetActivites } from '@/features/departements/activites'
import { resetBudget } from '@/features/departements/budget'
import { resetDecisions } from '@/features/departements/decisions'
import { resetEquipe } from '@/features/departements/equipe'
import { resetIntegration } from '@/features/departements/integration'
import { resetProjets } from '@/features/departements/projets'
import { resetRapports } from '@/features/departements/rapports'
import { resetCirculations } from '@/features/notifications/circulation'
import { resetDemandes } from '@/features/notifications/store'
import { resetActivitesFamille } from '@/features/familles/activites'
import { resetPersonnePhotos } from '@/features/personnes/photos'
import { setTestAffectationsProvider } from '@/lib/writeAccess'
import { resetMockDb, mockDb } from '@/mocks/db'
import { handlers } from '@/mocks/handlers'
import { useAuthStore } from '@/stores/authStore'

export const server = setupServer(...handlers)

// jsdom ne fournit pas IntersectionObserver : on le simule en signalant
// chaque élément observé comme visible, comme avec « prefers-reduced-motion ».
vi.stubGlobal(
  'IntersectionObserver',
  class {
    private callback: IntersectionObserverCallback

    constructor(callback: IntersectionObserverCallback) {
      this.callback = callback
    }
    observe(target: Element) {
      this.callback(
        [{ isIntersecting: true, target } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      )
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  },
)

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  setTestAffectationsProvider(() => ({
    dept: mockDb.affectations,
    famille: mockDb.affectationsFamille,
  }))
})

afterEach(() => {
  cleanup()
  server.resetHandlers()
  resetMockDb()
  resetPersonnePhotos()
  resetActivites()
  resetActivitesFamille()
  resetEquipe()
  resetIntegration()
  resetBudget()
  resetRapports()
  resetProjets()
  resetDecisions()
  resetDemandes()
  resetCirculations()
  useAuthStore.getState().closeSession()
  localStorage.clear()
  sessionStorage.clear()
})

afterAll(() => server.close())
