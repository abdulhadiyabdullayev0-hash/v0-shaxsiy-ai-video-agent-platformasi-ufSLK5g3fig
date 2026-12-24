import { StudioShell } from '@/components/studio/studio-shell'
import { getEngineInfo } from '@/lib/video/ffmpeg'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const engine = await getEngineInfo()
  return <StudioShell engine={engine} />
}
