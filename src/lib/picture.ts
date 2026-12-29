// Save the 2D plan as a PNG picture.
import { PLOT_SIZE } from '../data/rooms'

/** The picture as a data address. A picture inside an SVG file cannot load anything from the web. */
async function inline(href: string): Promise<string | null> {
  try {
    const r = await fetch(href)
    if (!r.ok) return null
    const blob = await r.blob()
    return await new Promise((done) => {
      const f = new FileReader()
      f.onload = () => done(String(f.result))
      f.onerror = () => done(null)
      f.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

function pageCss(): string {
  let out = ''
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) out += rule.cssText + '\n'
    } catch {
      // A style sheet from a different site: it has nothing for the plan.
    }
  }
  return out
}

/** Draw the plan (the whole plot, or the part `box` of it) with a title below it. */
export async function planPicture(svg: SVGSVGElement, title: string, sub: string, box = { x: 0, y: 0, w: PLOT_SIZE, h: PLOT_SIZE }): Promise<Blob | null> {
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.querySelectorAll('.room-ghost, .piece-ghost, .ghost-pic, .box-select').forEach((e) => e.remove())
  copy.querySelectorAll('.selected').forEach((e) => e.classList.remove('selected'))
  const seen = new Map<string, Promise<string | null>>()
  await Promise.all(
    [...copy.querySelectorAll('image')].map(async (img) => {
      const href = img.getAttribute('href') ?? ''
      if (href.startsWith('data:')) return
      let data = seen.get(href)
      if (!data) seen.set(href, (data = inline(href)))
      const url = await data
      if (url) img.setAttribute('href', url)
      else img.remove()
    }),
  )
  const px = Math.min(48, 3000 / Math.max(box.w, box.h))
  const foot = 3.4
  const [w, h] = [Math.round(box.w * px), Math.round((box.h + foot) * px)]
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  copy.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h + foot}`)
  copy.setAttribute('width', String(w))
  copy.setAttribute('height', String(h))
  copy.setAttribute('data-theme', document.documentElement.dataset.theme ?? '')
  copy.classList.remove('lod-far')
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style')
  style.textContent = pageCss()
  copy.prepend(style)
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy))
  const img = new Image()
  await new Promise((done, fail) => {
    img.onload = done
    img.onerror = () => fail(new Error('The picture could not be made'))
    img.src = src
  })
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const g = out.getContext('2d')!
  g.drawImage(img, 0, 0, w, h)
  const y = box.h * px
  const vars = getComputedStyle(document.documentElement)
  const colour = (n: string) => vars.getPropertyValue(n).trim()
  g.fillStyle = colour('--panel')
  g.fillRect(0, y, w, h - y)
  g.fillStyle = colour('--gold')
  g.fillRect(0, y, w, Math.max(2, px * 0.08))
  g.textBaseline = 'middle'
  g.font = `600 ${px * 1.25}px ${vars.fontFamily}`
  g.fillText(title, px, y + px * 1.25, w - px * 2)
  g.fillStyle = colour('--muted')
  g.font = `${px * 0.72}px ${vars.fontFamily}`
  g.fillText(sub, px, y + px * 2.5, w - px * 2)
  return new Promise((done) => out.toBlob(done, 'image/png'))
}
