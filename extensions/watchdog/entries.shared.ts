import { defineEntry } from '@earendil-works/pi-durable'
import type { Failure, Offline } from './refs.ts'

export const FailureEntry = defineEntry<Failure>('watchdog.failure')

export const StandingFailureEntry = defineEntry<Failure>('watchdog.standing-failure')

export const LeftOutEntry = defineEntry<{ entries: number[] }>('watchdog.left-out')

export const OfflineEntry = defineEntry<Offline>('watchdog.offline')
