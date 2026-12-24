'use client'

import useSWR from 'swr'
import type { PublicSettings } from '@/lib/agent/settings'
import type { AgentRun } from '@/lib/agent/types'

async function jsonFetcher<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`So‘rov xatosi (${response.status})`)
  return (await response.json()) as T
}

export function isRunActive(run: AgentRun | null | undefined): boolean {
  return run?.status === 'queued' || run?.status === 'running'
}

export function useAgentRun(id: string | null) {
  const { data, error } = useSWR<AgentRun>(id ? `/api/agent/runs/${id}` : null, jsonFetcher, {
    refreshInterval: (latest) => (latest && !isRunActive(latest) ? 0 : 600),
    revalidateOnFocus: false,
  })
  return { run: data ?? null, error }
}

export function useAgentSettings() {
  const { data, error, mutate } = useSWR<PublicSettings>('/api/agent/settings', jsonFetcher, {
    revalidateOnFocus: false,
  })
  return { settings: data ?? null, error, refresh: () => mutate() }
}
