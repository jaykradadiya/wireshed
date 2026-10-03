import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  acceptInvitation,
  addWorkspaceMember,
  createEndpoint,
  createInvitation,
  EVENT_PAGE_SIZE,
  getAdminEndpoints,
  getAdminKey,
  getAdminOrganizations,
  listEndpoints,
  listEvents,
  listWorkspaceMembers,
  replayEvent,
  removeWorkspaceMember,
  setAdminKey,
  setWorkspaceMemberRole,
  submitFeedback,
  getAdminFeedback,
  getAdminFeedbackStats,
  updateAdminFeedback,
  deleteAdminFeedback,
  listDeadLetters,
  discardDeadLetters,
  requeueDeadLetters,
  getIPRules,
  replaceIPRules,
  createReplayJob,
  listReplayJobs,
  getReplayJob,
} from '@/lib/api'

function okJSON(body: unknown) {
  const text = JSON.stringify(body)
  return {
    ok: true,
    status: 200,
    text: async () => text,
  }
}

describe('api client', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v)
      },
      removeItem: (k: string) => {
        store.delete(k)
      },
    })
    setAdminKey('test-key')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('stores and reads admin key', () => {
    expect(getAdminKey()).toBe('test-key')
    setAdminKey('other')
    expect(getAdminKey()).toBe('other')
  })

  it('sends admin key and parses endpoint list', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okJSON({
        endpoints: [{ id: '1', name: 'a', slug: 'a', forward_to: '', is_active: true, created_at: '' }],
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const endpoints = await listEndpoints()
    expect(endpoints).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledOnce()
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const headers = new Headers(init.headers)
    expect(headers.get('X-Admin-Key')).toBe('test-key')
  })

  it('posts create endpoint body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okJSON({
        endpoint: { id: '1', name: 'n', slug: 's', forward_to: '', is_active: true, created_at: '' },
        public_url: 'http://localhost/h/s',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await createEndpoint({ name: 'n', slug: 's' })
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/v1/endpoints')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ name: 'n', slug: 's' })
  })

  it('throws on non-ok responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        statusText: 'Unauthorized',
        text: async () => '{"error":"unauthorized"}',
      }),
    )
    await expect(replayEvent('evt')).rejects.toThrow(/unauthorized/)
  })

  it('lists events with limit and offset query params', async () => {
    const fetchMock = vi.fn().mockResolvedValue(okJSON({ events: [] }))
    vi.stubGlobal('fetch', fetchMock)
    await listEvents('demo', { limit: EVENT_PAGE_SIZE, offset: 50 })
    const [path] = fetchMock.mock.calls[0] as [string]
    expect(path).toBe('/v1/endpoints/demo/events?limit=50&offset=50')
  })

  it('prefixes requests with VITE_API_BASE_URL', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com')
    const fetchMock = vi.fn().mockResolvedValue(okJSON({ endpoints: [] }))
    vi.stubGlobal('fetch', fetchMock)
    await listEndpoints()
    const [path] = fetchMock.mock.calls[0] as [string]
    expect(path).toBe('https://api.example.com/v1/endpoints')
  })

  it('lists admin organizations', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okJSON({
        organizations: [{ id: 'o1', name: 'Acme', is_active: true, created_at: '' }],
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const res = await getAdminOrganizations()
    expect(res.organizations).toHaveLength(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/v1/admin/organizations')
  })

  it('posts create invitation with role and email', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okJSON({
        invitation: {
          id: 'i1',
          organization_id: 'org-1',
          email: 'dev@example.com',
          role: 'developer',
          expires_at: '',
          created_at: '',
        },
        token: 'raw-token',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const res = await createInvitation('org-1', 'developer', 'dev@example.com')
    expect(res.token).toBe('raw-token')
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/v1/organizations/org-1/invitations')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ role: 'developer', email: 'dev@example.com' })
  })

  it('posts accept invitation with token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(okJSON({ organization_id: 'org-9' }))
    vi.stubGlobal('fetch', fetchMock)
    const res = await acceptInvitation('abc123token')
    expect(res.organization_id).toBe('org-9')
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/v1/invitations/accept')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ token: 'abc123token' })
  })

  it('lists workspace members', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okJSON({
        members: [
          {
            workspace_id: 'ws-1',
            user_id: 'u-1',
            email: 'a@example.com',
            role: 'developer',
            created_at: '',
          },
        ],
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const members = await listWorkspaceMembers('ws-1')
    expect(members).toHaveLength(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/v1/workspaces/ws-1/members')
  })

  it('adds and updates workspace members', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        okJSON({
          member: {
            workspace_id: 'ws-1',
            user_id: 'u-2',
            email: 'b@example.com',
            role: 'viewer',
            created_at: '',
          },
        }),
      )
      .mockResolvedValueOnce({ ok: true, status: 204, text: async () => '' })
    vi.stubGlobal('fetch', fetchMock)
    const member = await addWorkspaceMember('ws-1', 'u-2', 'viewer')
    expect(member.user_id).toBe('u-2')
    await setWorkspaceMemberRole('ws-1', 'u-2', 'developer')
    const addCall = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(addCall[0]).toBe('/v1/workspaces/ws-1/members')
    expect(JSON.parse(String(addCall[1].body))).toEqual({ user_id: 'u-2', role: 'viewer' })
    const patchCall = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(patchCall[0]).toBe('/v1/workspaces/ws-1/members/u-2')
    expect(patchCall[1].method).toBe('PATCH')
  })

  it('removes workspace members', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204, text: async () => '' })
    vi.stubGlobal('fetch', fetchMock)
    await removeWorkspaceMember('ws-1', 'u-2')
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/v1/workspaces/ws-1/members/u-2')
    expect(init.method).toBe('DELETE')
  })

  it('fetches admin endpoints with nested stats and total analytics', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okJSON({
        endpoints: [
          {
            id: 'ep-1',
            name: 'EP 1',
            slug: 'ep-1',
            forward_to: 'http://localhost:8080',
            is_active: true,
            created_at: '',
            stats: {
              total_events: 10,
              total_attempts: 12,
              forwarded: 8,
              failed: 2,
              retriggered: 2,
              success_rate: 80,
            },
          },
        ],
        total_analytics: {
          total_events: 10,
          total_attempts: 12,
          forwarded: 8,
          failed: 2,
          retriggered: 2,
          success_rate: 80,
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const res = await getAdminEndpoints()
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/v1/admin/endpoints')
    const headers = new Headers(init.headers)
    expect(headers.get('X-Admin-Key')).toBe('test-key')
    expect(res.endpoints).toHaveLength(1)
    expect(res.endpoints[0].stats?.total_events).toBe(10)
    expect(res.total_analytics?.total_events).toBe(10)
    expect(res.total_analytics?.retriggered).toBe(2)
  })

  it('submits feedback payload', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okJSON({
        id: 'fb-1',
        category: 'bug',
        title: 'App crash',
        description: 'Details',
        severity: 'high',
        status: 'open',
        admin_notes: '',
        metadata: {},
        created_at: '',
        updated_at: '',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const item = await submitFeedback({
      category: 'bug',
      title: 'App crash',
      description: 'Details',
      severity: 'high',
      contact_email: 'user@example.com',
    })
    expect(item.id).toBe('fb-1')
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/v1/feedback')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({
      category: 'bug',
      title: 'App crash',
      description: 'Details',
      severity: 'high',
      contact_email: 'user@example.com',
    })
  })

  it('gets admin feedback with filters and query parameters', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okJSON({
        items: [],
        total: 0,
        stats: { total: 0, open: 0, bugs: 0, feature_requests: 0, improvements: 0, general: 0, resolved: 0 },
        limit: 20,
        offset: 0,
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await getAdminFeedback({ category: 'bug', status: 'open', search: 'crash', limit: 20, offset: 40 })
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toContain('/v1/admin/feedback?')
    expect(path).toContain('category=bug')
    expect(path).toContain('status=open')
    expect(path).toContain('search=crash')
    expect(path).toContain('limit=20')
    expect(path).toContain('offset=40')
    const headers = new Headers(init.headers)
    expect(headers.get('X-Admin-Key')).toBe('test-key')
  })

  it('gets admin feedback stats', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okJSON({
        total: 5,
        open: 3,
        bugs: 2,
        feature_requests: 2,
        improvements: 1,
        general: 0,
        resolved: 2,
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const stats = await getAdminFeedbackStats()
    expect(stats.total).toBe(5)
    expect(stats.bugs).toBe(2)
    const [path] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/v1/admin/feedback/stats')
  })

  it('updates admin feedback status and notes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okJSON({
        id: 'fb-1',
        category: 'bug',
        title: 'App crash',
        description: 'Details',
        severity: 'high',
        status: 'resolved',
        admin_notes: 'Fixed',
        metadata: {},
        created_at: '',
        updated_at: '',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const res = await updateAdminFeedback('fb-1', { status: 'resolved', admin_notes: 'Fixed' })
    expect(res.status).toBe('resolved')
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/v1/admin/feedback/fb-1')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({ status: 'resolved', admin_notes: 'Fixed' })
  })

  it('deletes admin feedback', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204, text: async () => '' })
    vi.stubGlobal('fetch', fetchMock)

    await deleteAdminFeedback('fb-1')
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/v1/admin/feedback/fb-1')
    expect(init.method).toBe('DELETE')
  })

  it('manages dead letters (list, requeue, discard)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okJSON({ events: [{ id: 'dlq-1' }], total: 1 }))
      .mockResolvedValueOnce(okJSON({ requeued: 1 }))
      .mockResolvedValueOnce(okJSON({ discarded: 1 }))
    vi.stubGlobal('fetch', fetchMock)

    const list = await listDeadLetters('demo-ep', { limit: 10, offset: 0 })
    expect(list.events).toHaveLength(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/v1/endpoints/demo-ep/dead-letters?limit=10&offset=0')

    const reqRes = await requeueDeadLetters('demo-ep', ['dlq-1'])
    expect(reqRes.requeued).toBe(1)
    expect(fetchMock.mock.calls[1][0]).toBe('/v1/endpoints/demo-ep/dead-letters/requeue')

    const disRes = await discardDeadLetters('demo-ep', ['dlq-1'])
    expect(disRes.discarded).toBe(1)
    expect(fetchMock.mock.calls[2][0]).toBe('/v1/endpoints/demo-ep/dead-letters/discard')
  })

  it('manages IP rules (list and replace)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okJSON({ rules: [{ id: 'r-1', cidr: '10.0.0.0/8', action: 'allow' }] }))
      .mockResolvedValueOnce(okJSON({ rules: [{ id: 'r-2', cidr: '192.168.0.0/16', action: 'block' }] }))
    vi.stubGlobal('fetch', fetchMock)

    const rules = await getIPRules('ep-1')
    expect(rules).toHaveLength(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/v1/endpoints/ep-1/ip-rules')

    const updated = await replaceIPRules('ep-1', [{ cidr: '192.168.0.0/16', action: 'block' }])
    expect(updated).toHaveLength(1)
    expect(fetchMock.mock.calls[1][0]).toBe('/v1/endpoints/ep-1/ip-rules')
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT')
  })

  it('manages replay jobs (create, list, get)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okJSON({ job: { id: 'job-1', status: 'pending', total_events: 5 } }))
      .mockResolvedValueOnce(okJSON({ jobs: [{ id: 'job-1', status: 'pending' }] }))
      .mockResolvedValueOnce(okJSON({ job: { id: 'job-1', status: 'completed' } }))
    vi.stubGlobal('fetch', fetchMock)

    const created = await createReplayJob('demo-ep', { status: 'FAILED' })
    expect(created.id).toBe('job-1')
    expect(fetchMock.mock.calls[0][0]).toBe('/v1/endpoints/demo-ep/replays?status=FAILED')

    const jobs = await listReplayJobs('demo-ep', 10)
    expect(jobs).toHaveLength(1)
    expect(fetchMock.mock.calls[1][0]).toBe('/v1/endpoints/demo-ep/replays?limit=10')

    const job = await getReplayJob('job-1')
    expect(job.status).toBe('completed')
    expect(fetchMock.mock.calls[2][0]).toBe('/v1/replays/job-1')
  })
})
