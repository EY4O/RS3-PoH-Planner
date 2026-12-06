/** A safe file name from a plan name. */
export function fileBase(planName: string): string {
  return planName.replace(/[^\w-]+/g, '_') || 'house'
}

/** Save text as a file on the player's computer. */
export function downloadFile(name: string, content: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}
