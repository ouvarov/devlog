import Link from 'next/link'
import type { FC } from 'react'

import type { DraftTaskProposal as Proposal } from '@devlog/shared'

import { Badge } from '@/components/Badge/Badge'
import { Button, getButtonClassName } from '@/components/Button/Button'
import { PRIORITY_LABELS, PRIORITY_TONES, STATUS_LABELS, STATUS_TONES } from '@/config/taskDisplay'

import styles from './DraftTaskProposal.module.scss'

type DraftTaskProposalProps = {
  proposal: Proposal
  onApply: () => void
  onBack: () => void
}

type TaskLinkProps = {
  id: number
  title: string
}

type DecisionProps = {
  proposal: Proposal
}

const getTaskHref = (id: number): string => `/tasks/${id}`

const TaskLink: FC<TaskLinkProps> = ({ id, title }) => (
  <Link href={getTaskHref(id)} className={styles.link}>
    #{id} {title}
  </Link>
)

const Decision: FC<DecisionProps> = ({ proposal }) => {
  if (proposal.decision === 'subtask') {
    return (
      <>
        Subtask of <TaskLink id={proposal.parent.id} title={proposal.parent.title} />
      </>
    )
  }

  if (proposal.decision === 'duplicate') {
    const { id, title, status } = proposal.duplicateOf
    return (
      <>
        Looks like a duplicate of <TaskLink id={id} title={title} />{' '}
        <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>
      </>
    )
  }

  return <>New task</>
}

const DraftTaskProposal: FC<DraftTaskProposalProps> = ({ proposal, onApply, onBack }) => {
  const isDuplicate = proposal.decision === 'duplicate'

  return (
    <section className={styles.proposal}>
      <div className={styles.decision}>
        <h3 className={styles.heading}>
          <Decision proposal={proposal} />
        </h3>
        <p className={styles.reason}>{proposal.reason}</p>
      </div>

      <dl className={styles.fields}>
        <div className={styles.field}>
          <dt className={styles.label}>Title</dt>
          <dd className={styles.title}>{proposal.title}</dd>
        </div>
        {proposal.description && (
          <div className={styles.field}>
            <dt className={styles.label}>Description</dt>
            <dd className={styles.text}>{proposal.description}</dd>
          </div>
        )}
        <div className={styles.field}>
          <dt className={styles.label}>Status and priority</dt>
          <dd className={styles.badges}>
            <Badge tone={STATUS_TONES[proposal.status]}>{STATUS_LABELS[proposal.status]}</Badge>
            <Badge tone={PRIORITY_TONES[proposal.priority]}>
              {PRIORITY_LABELS[proposal.priority]}
            </Badge>
          </dd>
        </div>
        <div className={styles.field}>
          <dt className={styles.label}>Why this priority</dt>
          <dd className={styles.text}>{proposal.priorityReason}</dd>
        </div>
      </dl>

      {proposal.assumptions.length > 0 && (
        <section className={styles.assumptions}>
          <h4 className={styles.label}>Assumptions</h4>
          <ul className={styles.assumptionList}>
            {proposal.assumptions.map((assumption, index) => (
              <li key={index}>{assumption}</li>
            ))}
          </ul>
        </section>
      )}

      <div className={styles.actions}>
        <Button onClick={onBack}>Back to the form</Button>
        {isDuplicate ? (
          <>
            <Button onClick={onApply}>Use as new task</Button>
            <Link
              href={getTaskHref(proposal.duplicateOf.id)}
              className={getButtonClassName('primary')}
            >
              Open task
            </Link>
          </>
        ) : (
          <Button variant="primary" onClick={onApply}>
            Use this
          </Button>
        )}
      </div>
    </section>
  )
}

export { DraftTaskProposal }
