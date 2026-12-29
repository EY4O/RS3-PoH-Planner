/** A safe file name from a plan name. */
export function fileBase(planName: string): string {
  return planName.replace(/[^\w-]+/g, '_') || 'house'
}

/** Save data as a file on the player's computer. */
export function downloadBlob(name: string, blob: Blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  // Later: some browsers read the address after the click.
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

/** Save text as a file on the player's computer. */
export function downloadFile(name: string, content: string, type: string) {
  downloadBlob(name, new Blob([content], { type }))
}
