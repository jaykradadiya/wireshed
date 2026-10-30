import useSWR from 'swr'
import { createReplayJob, getReplayJob, listReplayJobs, type ReplayJobFilter } from '../lib/api'
import type { ReplayJob } from '../types'

const ACTIVE_STATUSES = new Set(['PENDING', 'RUNNING'])

export function useReplayJobs(slug: string | null) {
  const { data, error, isLoading, mutate } = useSWR(
    slug ? ['replay-jobs', slug] : null,
    () => listReplayJobs(slug as string),
    {
      refreshInterval: (latest) => {
        const jobs = (latest ?? []) as ReplayJob[]
        return jobs.some((j) => ACTIVE_STATUSES.has(j.status)) ? 2000 : 0
      },
      revalidateOnFocus: true,
    },
  )

  async function create(filter?: ReplayJobFilter) {
    if (!slug) throw new Error('no endpoint selected')
    const result = await createReplayJob(slug, filter)
    await mutate()
    return result
  }

  return {
    jobs: (data ?? []) as ReplayJob[],
    error,
    isLoading,
    mutate,
    create,
  }
}

export function useReplayJob(jobId: string | null) {
  const { data, error, isLoading, mutate } = useSWR(
    jobId ? ['replay-job', jobId] : null,
    () => getReplayJob(jobId as string),
    {
      refreshInterval: (latest) => (latest && ACTIVE_STATUSES.has(latest.status) ? 2000 : 0),
    },
  )

  return {
    job: data ?? null,
    error,
    isLoading,
    mutate,
  }
}
