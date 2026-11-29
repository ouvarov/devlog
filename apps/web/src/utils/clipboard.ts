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

export { copyText }
