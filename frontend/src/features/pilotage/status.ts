import { useSyncExternalStore } from 'react'
import {
  getPilotageSyncStatus,
  subscribePilotageSyncStatus,
  type PilotageSyncStatus,
} from './sync'

export function usePilotageSyncStatus(): PilotageSyncStatus {
  return useSyncExternalStore(
    subscribePilotageSyncStatus,
    getPilotageSyncStatus,
    getPilotageSyncStatus,
  )
}
