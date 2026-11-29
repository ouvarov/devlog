import type { FC } from 'react'

import type { StatusUpdateBasis as Basis } from '@devlog/shared'

import { Badge } from '@/components/Badge/Badge'
import { NewTabTaskLink } from '@/components/NewTabTaskLink/NewTabTaskLink'
import { STATUS_LABELS, STATUS_TONES } from '@/config/taskDisplay'
import { formatLastChange, formatSubtaskCount } from '@/utils/statusUpdate'

import styles from './StatusUpdateBasis.module.scss'

type StatusUpdateBasisProps = {
  basis: Basis
}

const StatusUpdateBasis: FC<StatusUpdateBasisProps> = ({ basis }) => (
  <section className={styles.basis}>
    <h3 className={styles.heading}>Based on</h3>
    <dl className={styles.fields}>
      <dt className={styles.label}>Task status</dt>
      <dd className={styles.value}>
        <Badge tone={STATUS_TONES[basis.task.status]}>{STATUS_LABELS[basis.task.status]}</Badge>
      </dd>

      {basis.parent && (
        <>
          <dt className={styles.label}>Parent</dt>
          <dd className={styles.value}>
            <NewTabTaskLink
              id={basis.parent.id}
              title={basis.parent.title}
              className={styles.link}
            />
          </dd>
        </>
      )}

      <dt className={styles.label}>Subtasks</dt>
      <dd className={styles.value}>{formatSubtaskCount(basis.subtasks)}</dd>

      <dt className={styles.label}>Last change</dt>
      <dd className={styles.value}>
        {formatLastChange(basis.lastActivityDays)}{' '}
        {basis.isStale && <Badge tone="warning">Stale</Badge>}
      </dd>

      {basis.done.length > 0 && (
        <>
          <dt className={styles.label}>Done</dt>
          <dd className={styles.value}>
            <ul className={styles.list}>
              {basis.done.map(({ id, title }) => (
                <li key={id}>
                  <NewTabTaskLink id={id} title={title} className={styles.link} />
                </li>
              ))}
            </ul>
          </dd>
        </>
      )}

      {basis.next.length > 0 && (
        <>
          <dt className={styles.label}>Next</dt>
          <dd className={styles.value}>
            <ul className={styles.list}>
              {basis.next.map(({ id, title, status }) => (
                <li key={id}>
                  <NewTabTaskLink id={id} title={title} className={styles.link} />{' '}
                  <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>
                </li>
              ))}
            </ul>
          </dd>
        </>
      )}

      {basis.blockers.length > 0 && (
        <>
          <dt className={styles.label}>Blockers</dt>
          <dd className={styles.value}>
            <ul className={styles.list}>
              {basis.blockers.map(({ text, task }, index) => (
                <li key={index}>
                  {text}
                  {task && (
                    <span className={styles.blockerTask}>
                      <NewTabTaskLink id={task.id} title={task.title} className={styles.link} />{' '}
                      <Badge tone={STATUS_TONES[task.status]}>{STATUS_LABELS[task.status]}</Badge>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </dd>
        </>
      )}
    </dl>
  </section>
)

export { StatusUpdateBasis }
