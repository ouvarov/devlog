const copyText = async (text: string): Promise<boolean> => {
  // undefined outside a secure context (plain http on a LAN address), although the DOM types say otherwise
  if (!navigator.clipboard?.writeText) return false

  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export { copyText }
