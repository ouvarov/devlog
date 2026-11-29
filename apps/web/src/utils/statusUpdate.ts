import type { CopyState } from '@/types/statusUpdate'
import { pluralize } from '@/utils/text'

const COPY_STATUS_TEXT = {
  idle: '',
  copied: 'Copied to the clipboard.',
  failed: 'Could not copy. The text is selected: press Ctrl+C (Cmd+C on Mac).',
} satisfies Record<CopyState, string>

const toCopyState = (isCopied: boolean): CopyState => (isCopied ? 'copied' : 'failed')

const formatLastChange = (days: number): string =>
  days === 0 ? 'Today' : `${pluralize(days, 'day')} ago`

const formatSubtaskCount = ({ done, total }: { done: number; total: number }): string =>
  total === 0 ? 'None' : `${done}/${total} done`

export { COPY_STATUS_TEXT, formatLastChange, formatSubtaskCount, toCopyState }
