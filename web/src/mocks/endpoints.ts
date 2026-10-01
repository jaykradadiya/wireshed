import type { Endpoint } from '../types'

export const mockEndpoints: readonly Endpoint[] = [
  {
    id: 'ep_stripe_01',
    name: 'Stripe',
    slug: 'stripe',
    forward_to: 'http://127.0.0.1:3000/webhooks/stripe',
    is_active: true,
    created_at: '2026-09-28T10:00:00.000Z',
  },
  {
    id: 'ep_github_01',
    name: 'GitHub',
    slug: 'github',
    forward_to: 'http://127.0.0.1:3000/webhooks/github',
    is_active: true,
    created_at: '2026-09-29T12:00:00.000Z',
  },
]

export function publicUrlFor(slug: string): string {
  return `${window.location.origin}/h/${slug}`
}

function slugify(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned || `ep-${Date.now().toString(36)}`
}

export function createMockEndpoint(input: {
  name: string
  slug?: string
  forward_to: string
}): Endpoint {
  const slug = input.slug?.trim() ? slugify(input.slug) : slugify(input.name)
  return {
    id: `ep_${slug}_${Date.now().toString(36)}`,
    name: input.name.trim() || slug,
    slug,
    forward_to: input.forward_to.trim(),
    is_active: true,
    created_at: new Date().toISOString(),
  }
}
