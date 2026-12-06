import { decodePlan, sanitizePlan, type Plan } from './plan'

// Share links: plan JSON, deflate-compressed, base64url, with a "z." prefix.
// Old links (plain base64 JSON) still open.

function toB64Url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64Url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

/** Compact form: the "I have" counts stay out of share links. Furniture sizes that the player set stay in. */
export async function encodeShare(plan: Plan): Promise<string> {
  const slim = { ...plan, have: {} }
  const bytes = new TextEncoder().encode(JSON.stringify(slim))
  return 'z.' + toB64Url(await pipe(bytes, new CompressionStream('deflate-raw')))
}

export async function decodeShare(s: string): Promise<Plan | null> {
  if (!s.startsWith('z.')) return decodePlan(s)
  try {
    const bytes = await pipe(fromB64Url(s.slice(2)), new DecompressionStream('deflate-raw'))
    return sanitizePlan(JSON.parse(new TextDecoder().decode(bytes)))
  } catch {
    return null
  }
}
