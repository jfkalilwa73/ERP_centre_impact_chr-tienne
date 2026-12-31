import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

/**
 * Les mocks MSW remplacent l'API tant que le backend Laravel n'expose pas les
 * routes du contrat. Basculer VITE_USE_MOCKS sur false pour taper le vrai serveur.
 * Le garde sur VITE_APP_ENV interdit toute simulation en production, même si la
 * variable y était laissée à true par erreur.
 */
async function startMockServer() {
  const isMockingAllowed =
    import.meta.env.VITE_USE_MOCKS === 'true' && import.meta.env.VITE_APP_ENV !== 'production'

  if (!isMockingAllowed) return

  const { worker } = await import('./mocks/browser')
  await worker.start({ onUnhandledRequest: 'bypass' })
}

const root = createRoot(document.getElementById('root')!)

function Demarrage({ erreur }: { erreur?: string }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[#130025] px-6 text-center text-white">
      <img
        src="/logo-icc-blanc.png"
        alt="Impact Centre Chrétien"
        className="w-56 max-w-[70vw] opacity-90"
      />
      {!erreur && (
        <div className="size-9 animate-spin rounded-full border-[3px] border-white/20 border-t-white" />
      )}
      <div role={erreur ? 'alert' : 'status'} className="max-w-xl">
        <p className="text-sm text-white/70">
          {erreur ? 'Impossible de charger l’application.' : 'Démarrage de l’application…'}
        </p>
        {erreur && <pre className="mt-3 whitespace-pre-wrap break-words text-left text-sm text-white/70">{erreur}</pre>}
        {erreur && <p className="mt-3 text-sm text-white/70">Rechargez la page après correction.</p>}
      </div>
    </main>
  )
}

root.render(
  <StrictMode>
    <Demarrage />
  </StrictMode>,
)

async function demarrerApplication() {
  try {
    await startMockServer()
    const { default: App } = await import('./App.tsx')
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  } catch (error) {
    console.error('Impossible de démarrer l’application.', error)
    const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    root.render(
      <StrictMode>
        <Demarrage erreur={detail} />
      </StrictMode>,
    )
  }
}

void demarrerApplication()
