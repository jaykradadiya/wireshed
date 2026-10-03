import { describe, expect, it } from 'vitest'
import {
  aggregateEndpointStats,
  DEFAULT_ENDPOINT_STATS,
  sortEndpoints,
} from '@/lib/endpointAnalytics'
import type { Endpoint } from '@/types'

function makeTestEndpoint(partial: Partial<Endpoint>): Endpoint {
  return {
    id: 'ep-test',
    name: 'test',
    slug: 'test',
    forward_to: 'http://localhost:8080',
    is_active: true,
    created_at: new Date().toISOString(),
    ...partial,
  }
}

describe('endpointAnalytics', () => {
  describe('aggregateEndpointStats', () => {
    it('returns default zeroed stats on empty or null array', () => {
      expect(aggregateEndpointStats([])).toEqual(DEFAULT_ENDPOINT_STATS)
    })

    it('handles endpoints with undefined stats gracefully', () => {
      const ep1 = makeTestEndpoint({ id: '1' })
      const ep2 = makeTestEndpoint({ id: '2' })
      const res = aggregateEndpointStats([ep1, ep2])

      expect(res).toEqual({
        total_events: 0,
        total_attempts: 0,
        forwarded: 0,
        failed: 0,
        retriggered: 0,
        success_rate: 100,
      })
    })

    it('accurately sums events, attempts, forwarded, failed, and retriggered counts', () => {
      const ep1 = makeTestEndpoint({
        id: '1',
        stats: {
          total_events: 10,
          total_attempts: 14,
          forwarded: 8,
          failed: 2,
          retriggered: 4,
          success_rate: 80,
        },
      })
      const ep2 = makeTestEndpoint({
        id: '2',
        stats: {
          total_events: 25,
          total_attempts: 30,
          forwarded: 22,
          failed: 3,
          retriggered: 5,
          success_rate: 88,
        },
      })

      const res = aggregateEndpointStats([ep1, ep2])

      expect(res.total_events).toBe(35)
      expect(res.total_attempts).toBe(44)
      expect(res.forwarded).toBe(30)
      expect(res.failed).toBe(5)
      expect(res.retriggered).toBe(9)
      // 30 / (30 + 5) = 85.714... rounded to 1 decimal = 85.7%
      expect(res.success_rate).toBe(85.7)
    })

    it('calculates 100% success rate when no failures exist', () => {
      const ep = makeTestEndpoint({
        id: '1',
        stats: {
          total_events: 5,
          total_attempts: 6,
          forwarded: 5,
          failed: 0,
          retriggered: 1,
          success_rate: 100,
        },
      })
      const res = aggregateEndpointStats([ep])
      expect(res.success_rate).toBe(100)
    })
  })

  describe('sortEndpoints', () => {
    const epA = makeTestEndpoint({
      id: 'a',
      name: 'Alpha',
      stats: { total_events: 10, total_attempts: 12, forwarded: 8, failed: 2, retriggered: 2, success_rate: 80 },
    })
    const epB = makeTestEndpoint({
      id: 'b',
      name: 'Beta',
      stats: { total_events: 50, total_attempts: 55, forwarded: 45, failed: 5, retriggered: 5, success_rate: 90 },
    })
    const epC = makeTestEndpoint({
      id: 'c',
      name: 'Gamma',
      stats: { total_events: 5, total_attempts: 15, forwarded: 1, failed: 4, retriggered: 10, success_rate: 20 },
    })
    const epNoStats = makeTestEndpoint({
      id: 'd',
      name: 'Delta',
    })

    it('preserves default order when sortBy is default', () => {
      const sorted = sortEndpoints([epA, epB, epC], 'default')
      expect(sorted.map((e) => e.id)).toEqual(['a', 'b', 'c'])
    })

    it('sorts by total events descending', () => {
      const sorted = sortEndpoints([epA, epB, epC, epNoStats], 'events')
      expect(sorted.map((e) => e.id)).toEqual(['b', 'a', 'c', 'd'])
    })

    it('sorts by total attempts descending', () => {
      const sorted = sortEndpoints([epA, epB, epC, epNoStats], 'attempts')
      expect(sorted.map((e) => e.id)).toEqual(['b', 'c', 'a', 'd'])
    })

    it('sorts by failures descending', () => {
      const sorted = sortEndpoints([epA, epB, epC, epNoStats], 'failures')
      expect(sorted.map((e) => e.id)).toEqual(['b', 'c', 'a', 'd'])
    })

    it('sorts by retriggers descending', () => {
      const sorted = sortEndpoints([epA, epB, epC, epNoStats], 'retriggers')
      expect(sorted.map((e) => e.id)).toEqual(['c', 'b', 'a', 'd'])
    })
  })
})
