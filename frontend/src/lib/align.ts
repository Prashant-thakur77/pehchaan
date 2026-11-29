// Draws the similarity picture (base64 uint8, rows x cols) with the DTW path on top.

import type { Alignment } from '../api'

export function decodeSim(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function drawAlignment(cv: HTMLCanvasElement, a: Alignment, winner: boolean, zoom = 4): void {
  const sim = decodeSim(a.sim)
  const n = a.rows
  const m = a.cols
  let lo = 255
  let hi = 0
  for (const v of sim) {
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  const small = document.createElement('canvas')
  small.width = m
  small.height = n
  const sx = small.getContext('2d')
  const c = cv.getContext('2d')
  if (!sx || !c) return
  const img = sx.createImageData(m, n)
  for (let i = 0; i < n * m; i++) {
    const v = Math.pow((sim[i] - lo) / Math.max(1, hi - lo), 1.6) // stretch contrast for display
    img.data[i * 4] = 8 + v * 240
    img.data[i * 4 + 1] = 30 + v * 200
    img.data[i * 4 + 2] = 40 + v * 120
    img.data[i * 4 + 3] = 255
  }
  sx.putImageData(img, 0, 0)
  cv.width = m * zoom
  cv.height = n * zoom
  c.imageSmoothingEnabled = false
  c.drawImage(small, 0, 0, m * zoom, n * zoom)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const stroke = (color: string, width: number) => {
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    a.path.forEach(([i, j], q) => {
      const x = (j + 0.5) * zoom
      const y = (i + 0.5) * zoom
      if (q) c.lineTo(x, y)
      else c.moveTo(x, y)
    })
    c.stroke()
  }
  stroke('rgba(0,0,0,0.85)', zoom * 2.2)
  stroke(winner ? '#ffd54a' : '#e0e0e0', zoom * 0.9)
}
