import { afterEach, describe, expect, it, vi } from 'vitest'

import { copyText } from './clipboard'

const stubClipboard = (clipboard: Partial<Clipboard> | undefined) =>
  vi.stubGlobal('navigator', { clipboard })

describe('copyText', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('writes the text to the clipboard and reports success', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubClipboard({ writeText })

    await expect(copyText('*Status*')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('*Status*')
  })

  it('reports a failure when the browser has no clipboard API', async () => {
    stubClipboard(undefined)

    await expect(copyText('*Status*')).resolves.toBe(false)
  })

  it('reports a failure when the browser refuses the write', async () => {
    stubClipboard({ writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')) })

    await expect(copyText('*Status*')).resolves.toBe(false)
  })
})
