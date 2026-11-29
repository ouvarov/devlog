import type { CopyState } from '@/types/statusUpdate'

type SelectableField = Pick<HTMLTextAreaElement, 'focus' | 'select' | 'setSelectionRange'>

const copyText = async (text: string): Promise<boolean> => {
  // missing outside a secure context (http on a LAN address), although the DOM types always have it
  if (!navigator.clipboard?.writeText) return false

  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

const copyOrSelect = async (text: string, field: SelectableField | null): Promise<CopyState> => {
  if (await copyText(text)) return 'copied'
  field?.focus()
  field?.select()
  // iOS Safari ignores select() on a textarea and needs an explicit range
  field?.setSelectionRange(0, text.length)
  return 'failed'
}

export { copyOrSelect, copyText }
export type { SelectableField }
