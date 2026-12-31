import { useEffect, useSyncExternalStore } from 'react'
import { getActivitesVersion, subscribeActivites } from '@/features/departements/activites'
import { getBudgetVersion, subscribeBudget } from '@/features/departements/budget'
import { syncAlertes } from './alertes'
import { reappliquerEtatNotifications } from './etatSync'
import {
  getCirculationsVersion,
  subscribeCirculations,
  unreadCirculationsCount,
  visibleCirculations,
} from './circulation'
import { useInboxScope } from './inbox'
import { getDemandesVersion, subscribeDemandes, unreadDemandesCount } from './store'

export function useSyncAlertes() {
  const activitesVersion = useSyncExternalStore(subscribeActivites, getActivitesVersion, getActivitesVersion)
  const budgetVersion = useSyncExternalStore(subscribeBudget, getBudgetVersion, getBudgetVersion)
  useEffect(() => {
    syncAlertes()
    reappliquerEtatNotifications()
  }, [activitesVersion, budgetVersion])
  useEffect(() => {
    const intervalle = window.setInterval(() => {
      syncAlertes()
      reappliquerEtatNotifications()
    }, 5_000)
    return () => window.clearInterval(intervalle)
  }, [])
}

export function useUnreadDemandes() {
  const { user, isAdmin, isPasteur, isDge, isConseilPastoral, isGestionPersonnes, chefDepartementIds, superviseurDepartementIds } = useInboxScope()
  useSyncAlertes()
  useSyncExternalStore(subscribeDemandes, getDemandesVersion, getDemandesVersion)
  useSyncExternalStore(subscribeCirculations, getCirculationsVersion, getCirculationsVersion)

  const demandes = unreadDemandesCount({ isAdmin, idPersonne: user?.personne.idPersonne })
  if (!user) return demandes

  const circulations = visibleCirculations({
    idPersonne: user.personne.idPersonne,
    isAdmin,
    isPasteur,
    isDge,
    isConseilPastoral,
    isGestionPersonnes,
    superviseurDepartementIds,
    chefDepartementIds,
  })
  return demandes + unreadCirculationsCount(user.personne.idPersonne, circulations)
}
