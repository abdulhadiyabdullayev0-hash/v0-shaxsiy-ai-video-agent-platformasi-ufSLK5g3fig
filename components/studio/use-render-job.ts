'use client'

import useSWR from 'swr'
import type { RenderJob } from '@/lib/video/types'

const fetcher = async (url: string): Promise<RenderJob> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Render holati olinmadi')
  return response.json()
}

export function isJobActive(status: RenderJob['status'] | undefined): boolean {
  return status === 'queued' || status === 'preparing' || status === 'rendering' || status === 'finalizing'
}

export function useRenderJob(jobId: string | null | undefined) {
  const { data, error } = useSWR<RenderJob>(jobId ? `/api/render/${jobId}` : null, fetcher, {
    refreshInterval: (latest) => (latest && !isJobActive(latest.status) ? 0 : 300),
    revalidateOnFocus: false,
  })
  return { job: data, error }
}
