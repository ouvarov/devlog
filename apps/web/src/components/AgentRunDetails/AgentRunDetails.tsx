import type { FC } from 'react'

import { AgentRunMeta } from '@/components/AgentRunMeta/AgentRunMeta'
import { AgentTrace } from '@/components/AgentTrace/AgentTrace'
import type { AgentRun } from '@/types/decompose'

import styles from './AgentRunDetails.module.scss'

type AgentRunDetailsProps = {
  run: AgentRun
  maxSteps: number | null
}

const AgentRunDetails: FC<AgentRunDetailsProps> = ({ run, maxSteps }) => (
  <div className={styles.run}>
    <AgentRunMeta meta={run.meta} maxSteps={maxSteps} />
    <AgentTrace steps={run.trace} />
  </div>
)

export { AgentRunDetails }
