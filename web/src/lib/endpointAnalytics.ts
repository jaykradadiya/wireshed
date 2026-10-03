import type { Endpoint, EndpointStats } from '../types'

export const DEFAULT_ENDPOINT_STATS: EndpointStats = {
  total_events: 0,
  total_attempts: 0,
  forwarded: 0,
  failed: 0,
  retriggered: 0,
  success_rate: 100,
}

/**
 * Aggregates delivery and retrigger analytics across a list of endpoints.
 */
export function aggregateEndpointStats(endpoints: readonly Endpoint[]): EndpointStats {
  if (!endpoints || endpoints.length === 0) {
    return { ...DEFAULT_ENDPOINT_STATS }
  }

  const totals = endpoints.reduce(
    (acc, ep) => {
      acc.total_events += ep.stats?.total_events ?? 0
      acc.total_attempts += ep.stats?.total_attempts ?? 0
      acc.forwarded += ep.stats?.forwarded ?? 0
      acc.failed += ep.stats?.failed ?? 0
      acc.retriggered += ep.stats?.retriggered ?? 0
      return acc
    },
    { total_events: 0, total_attempts: 0, forwarded: 0, failed: 0, retriggered: 0 },
  )

  const attempted = totals.forwarded + totals.failed
  const success_rate = attempted > 0 ? Math.round((totals.forwarded / attempted) * 1000) / 10 : 100

  return {
    ...totals,
    success_rate,
  }
}

/**
 * Sorts endpoints by selected metrics criteria.
 */
export function sortEndpoints(
  endpoints: readonly Endpoint[],
  sortBy: 'default' | 'events' | 'attempts' | 'failures' | 'retriggers',
): Endpoint[] {
  const list = [...endpoints]
  switch (sortBy) {
    case 'events':
      return list.sort((a, b) => (b.stats?.total_events ?? 0) - (a.stats?.total_events ?? 0))
    case 'attempts':
      return list.sort((a, b) => (b.stats?.total_attempts ?? 0) - (a.stats?.total_attempts ?? 0))
    case 'failures':
      return list.sort((a, b) => (b.stats?.failed ?? 0) - (a.stats?.failed ?? 0))
    case 'retriggers':
      return list.sort((a, b) => (b.stats?.retriggered ?? 0) - (a.stats?.retriggered ?? 0))
    default:
      return list
  }
}
