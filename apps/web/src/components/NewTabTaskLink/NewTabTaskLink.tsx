import Link from 'next/link'
import type { FC } from 'react'

type NewTabTaskLinkProps = {
  id: number
  title: string
  className?: string
}

const NewTabTaskLink: FC<NewTabTaskLinkProps> = ({ id, title, className }) => (
  <Link href={`/tasks/${id}`} target="_blank" rel="noopener noreferrer" className={className}>
    #{id} {title}
  </Link>
)

export { NewTabTaskLink }
