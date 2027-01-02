import { useEffect, useMemo, useRef, useState } from 'react'
import type { ExpressionSpecification, Map as CarteMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { cn } from '@/lib/cn'

export type MarqueurCarte = {
  id: string
  nom: string
  detail?: string
  latitude: number
  longitude: number
}

const CENTRE_KINSHASA = { latitude: -4.36, longitude: 15.32, zoom: 14.2 }
const STYLE_CARTE = 'https://api.maptiler.com/maps/streets-v4-dark/style.json?key=WQaSAivBYpJoyldsRvKG'
const HAUTEUR_BATIMENT_DEFAUT = 12

const HAUTEUR_BATIMENTS: ExpressionSpecification = [
  'case',
  ['>', ['to-number', ['get', 'render_height'], 0], 0],
  ['to-number', ['get', 'render_height'], 0],
  HAUTEUR_BATIMENT_DEFAUT,
]

export function carteIndisponible() {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)
}

function webglDisponible() {
  if (typeof document === 'undefined') return false
  try {
    const canevas = document.createElement('canvas')
    return !!(canevas.getContext('webgl') || canevas.getContext('experimental-webgl'))
  } catch {
    return false
  }
}

function echapper(valeur: string) {
  return valeur.replace(/[&<>"']/g, (caractere) => {
    const entites: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return entites[caractere] ?? caractere
  })
}

type MapLibreNs = typeof import('maplibre-gl')

function bibliotheque(module: MapLibreNs): MapLibreNs {
  const candidats: unknown[] = [module]
  let courant: unknown = module
  for (let i = 0; i < 4 && courant && typeof courant === 'object'; i++) {
    const suivant = (courant as { default?: unknown }).default
    if (!suivant) break
    candidats.push(suivant)
    courant = suivant
  }
  const global_ = (globalThis as { maplibregl?: unknown }).maplibregl
  if (global_) candidats.push(global_)
  for (const candidat of candidats) {
    if (candidat && typeof (candidat as MapLibreNs).Map === 'function') return candidat as MapLibreNs
  }
  return module
}

function pastille(selection: boolean) {
  const element = document.createElement('span')
  const taille = selection ? 18 : 16
  element.style.display = 'block'
  element.style.width = `${taille}px`
  element.style.height = `${taille}px`
  element.style.borderRadius = '9999px'
  element.style.background = '#3c0173'
  element.style.border = selection ? '3px solid #ecb708' : '2px solid #fff'
  element.style.boxShadow = '0 1px 4px rgba(15,23,42,.45)'
  return element
}

function estMobile() {
  if (typeof navigator === 'undefined') return false
  return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (typeof window !== 'undefined' && window.innerWidth < 768)
}

function activerRelief(carte: CarteMap, mobile: boolean) {
  try {
    // Le terrain Mapterhorn renvoie des 404 en continu : on le desactive pour
    // eviter les requetes qui echouent et le travail GPU inutile. Le rendu 3D
    // reste assure par le pitch et l'extrusion des batiments.
    if (carte.getLayer('building-3d')) {
      carte.setLayerZoomRange('building-3d', 13, 24)
      carte.setPaintProperty('building-3d', 'fill-extrusion-height', mobile ? 0 : HAUTEUR_BATIMENTS)
    }
  } catch {
    // La vue reste utilisable si les hauteurs sont refusees.
  }
}

function voler(carte: CarteMap, cible: { latitude: number; longitude: number; zoom?: number }) {
  carte.flyTo({
    center: [cible.longitude, cible.latitude],
    zoom: cible.zoom ?? 16,
    pitch: 62,
    bearing: -18,
    duration: 900,
    essential: true,
  })
}

export function CarteOsm({
  marqueurs,
  selection = null,
  onChoisir,
  vol,
  hauteur = 'h-80',
  className,
}: {
  marqueurs: MarqueurCarte[]
  selection?: { latitude: number; longitude: number } | null
  onChoisir?: (latitude: number, longitude: number) => void
  vol?: { latitude: number; longitude: number; zoom?: number; cle: number } | null
  hauteur?: string
  className?: string
}) {
  const noeud = useRef<HTMLDivElement>(null)
  const carteRef = useRef<CarteMap | null>(null)
  const libRef = useRef<MapLibreNs | null>(null)
  const pastillesRef = useRef<Marker[]>([])
  const choixRef = useRef(onChoisir)
  const volRef = useRef(vol)
  const [erreurCarte, setErreurCarte] = useState<string | null>(null)
  const [tentative, setTentative] = useState(0)
  volRef.current = vol
  const dessinerRef = useRef<() => void>(() => {})
  const vueReglee = useRef(false)
  choixRef.current = onChoisir
  const cle = useMemo(() => JSON.stringify({ marqueurs, selection }), [marqueurs, selection])

  dessinerRef.current = () => {
    const lib = libRef.current
    const carte = carteRef.current
    if (!lib || !carte) return
    for (const pastilleExistante of pastillesRef.current) pastilleExistante.remove()
    pastillesRef.current = []
    const positions = [
      ...marqueurs.map((item) => ({ ...item, popup: true as const, choisi: false })),
      ...(selection
        ? [{ id: 'selection', nom: 'Position choisie', detail: undefined, ...selection, popup: false as const, choisi: true }]
        : []),
    ]
    for (const item of positions) {
      const marqueur = new lib.Marker({ element: pastille(item.choisi), anchor: 'center' }).setLngLat([
        item.longitude,
        item.latitude,
      ])
      if (item.popup) {
        const lignes = [echapper(item.nom), item.detail ? echapper(item.detail) : ''].filter(Boolean)
        marqueur.setPopup(new lib.Popup({ offset: 16, closeButton: false }).setHTML(lignes.join('<br>')))
      }
      marqueur.addTo(carte)
      pastillesRef.current.push(marqueur)
    }
    if (vueReglee.current) return
    vueReglee.current = true
    if (volRef.current) return
    if (positions.length === 0) {
      carte.jumpTo({
        center: [CENTRE_KINSHASA.longitude, CENTRE_KINSHASA.latitude],
        zoom: CENTRE_KINSHASA.zoom,
        pitch: 58,
        bearing: -18,
      })
    } else if (positions.length === 1) {
      const point = positions[0]!
      carte.jumpTo({
        center: [point.longitude, point.latitude],
        zoom: 15.6,
        pitch: 60,
        bearing: -18,
      })
    } else {
      const limites = new lib.LngLatBounds()
      for (const point of positions) limites.extend([point.longitude, point.latitude])
      carte.fitBounds(limites, { padding: 48, pitch: 52, bearing: -18, maxZoom: 15.5, duration: 0 })
    }
  }

  useEffect(() => {
    if (carteIndisponible() || !noeud.current) return
    const element = noeud.current
    let abandon = false

    void import('maplibre-gl').then((module) => {
      if (abandon || carteRef.current) return
      const lib = bibliotheque(module)
      libRef.current = lib
      const mobile = estMobile()
      const carte = new lib.Map({
        container: element,
        style: STYLE_CARTE,
        center: [CENTRE_KINSHASA.longitude, CENTRE_KINSHASA.latitude],
        zoom: CENTRE_KINSHASA.zoom,
        pitch: mobile ? 30 : 58,
        bearing: -18,
        maxPitch: mobile ? 45 : 72,
        attributionControl: { compact: true },
      })
      carteRef.current = carte
      let chargee = false
      carte.on('error', (evenement) => {
        const detail = evenement?.error
        const nom = detail && typeof detail === 'object' && 'name' in detail ? String((detail as { name?: unknown }).name) : ''
        const message = detail instanceof Error ? detail.message : String(detail ?? '')
        if (nom === 'GPUInitializationError' || /WebGL/i.test(message)) {
          setErreurCarte('webgl')
        } else {
          console.error('CarteOsm:', message || evenement)
          setErreurCarte('autre')
        }
      })
      carte.addControl(new lib.NavigationControl({ visualizePitch: true, showCompass: true }), 'top-left')
      carte.on('load', () => {
        if (abandon) return
        chargee = true
        activerRelief(carte, mobile)
        dessinerRef.current()
        const cible = volRef.current
        if (cible) voler(carte, cible)
        carte.resize()
      })
      // Timeout : si la carte ne charge pas (tuiles bloquees, rendu GPU en echec),
      // on affiche un message au lieu d'un ecran blanc. On se base sur l'evenement
      // "load" (rendu initial) et non sur loaded(), qui attend aussi le relief
      // Mapterhorn dont certaines tuiles peuvent echouer sans bloquer l'affichage.
      window.setTimeout(() => {
        if (abandon || chargee) return
        setErreurCarte('timeout')
      }, 12000)
      carte.on('click', (event) => {
        choixRef.current?.(
          Math.round(event.lngLat.lat * 1e6) / 1e6,
          Math.round(event.lngLat.lng * 1e6) / 1e6,
        )
      })
      window.setTimeout(() => carte.resize(), 200)
    })

    return () => {
      abandon = true
      for (const pastilleExistante of pastillesRef.current) pastilleExistante.remove()
      pastillesRef.current = []
      carteRef.current?.remove()
      carteRef.current = null
      libRef.current = null
      vueReglee.current = false
    }
  }, [tentative])

  useEffect(() => {
    if (carteRef.current?.isStyleLoaded()) dessinerRef.current()
  }, [cle])

  useEffect(() => {
    if (!vol || !carteRef.current) return
    voler(carteRef.current, vol)
  }, [vol])

  if (carteIndisponible()) {
    return <div className={cn('rounded-xl bg-slate-50', hauteur, className)} />
  }

  if (!webglDisponible() || erreurCarte === 'webgl') {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-xl bg-slate-100 p-4 text-center text-sm text-slate-600',
          hauteur,
          className,
        )}
      >
        La carte nécessite WebGL, non pris en charge par ce navigateur. Utilisez un navigateur récent ou un autre appareil.
      </div>
    )
  }

  if (erreurCarte === 'autre' || erreurCarte === 'timeout') {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-xl bg-slate-100 p-4 text-center text-sm text-slate-600',
          hauteur,
          className,
        )}
      >
        {erreurCarte === 'timeout' ? (
          <span>
            La carte met trop de temps à charger. Vérifiez votre connexion ou{' '}
            <button
              type="button"
              className="font-medium text-violet-700 underline underline-offset-2 hover:text-violet-900"
              onClick={() => {
                setErreurCarte(null)
                setTentative((t) => t + 1)
              }}
            >
              cliquez ici pour réessayer
            </button>
            .
          </span>
        ) : (
          'La carte a rencontré une erreur de chargement. Réessayez ou utilisez un autre appareil.'
        )}
      </div>
    )
  }

  return (
    <div
      ref={noeud}
      className={cn('carte-osm overflow-hidden rounded-xl', onChoisir && 'carte-osm-choix', hauteur, className)}
      role="application"
      aria-label={onChoisir ? 'Carte 3D pour placer la famille' : "Carte 3D des familles d'impact"}
    />
  )
}
