import { afterEach, describe, expect, it, vi } from 'vitest'

import { type SelectableField, copyOrSelect, copyText } from './clipboard'

const stubClipboard = (clipboard: Partial<Clipboard> | undefined) =>
  vi.stubGlobal('navigator', { clipboard })

const createField = () => ({
  focus: vi.fn<SelectableField['focus']>(),
  select: vi.fn<SelectableField['select']>(),
  setSelectionRange: vi.fn<SelectableField['setSelectionRange']>(),
})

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

describe('copyOrSelect', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reports a copy and leaves the field alone', async () => {
    stubClipboard({ writeText: vi.fn().mockResolvedValue(undefined) })
    const field = createField()

    await expect(copyOrSelect('*Status*', field)).resolves.toBe('copied')
    expect(field.focus).not.toHaveBeenCalled()
    expect(field.select).not.toHaveBeenCalled()
    expect(field.setSelectionRange).not.toHaveBeenCalled()
  })

  it('selects the text in the field when the copy fails, so the user can copy it by hand', async () => {
    stubClipboard({ writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')) })
    const field = createField()

    await expect(copyOrSelect('*Status*', field)).resolves.toBe('failed')
    expect(field.focus).toHaveBeenCalledOnce()
    expect(field.select).toHaveBeenCalledOnce()
    expect(field.setSelectionRange).toHaveBeenCalledWith(0, '*Status*'.length)
  })

  it('reports a failure when the field is gone', async () => {
    stubClipboard(undefined)

    await expect(copyOrSelect('*Status*', null)).resolves.toBe('failed')
  })
})
