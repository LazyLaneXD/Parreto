"use client"

import { useRef, useState } from "react"

type Point = { x: number; y: number }
type Selection = { left: number; top: number; right: number; bottom: number }

export default function CropModal({ src, onCancel, onApply }: {
  src: string
  onCancel: () => void
  onApply: (data: string) => void
}) {
  const image = useRef<HTMLImageElement>(null)
  const start = useRef<Point | null>(null)
  const [selection, setSelection] = useState<Selection>({ left: 10, top: 10, right: 90, bottom: 90 })
  const [ready, setReady] = useState(false)
  const [error, setError] = useState("")

  function point(event: React.PointerEvent<HTMLDivElement>): Point {
    const bounds = event.currentTarget.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(100, (event.clientX - bounds.left) / bounds.width * 100)),
      y: Math.max(0, Math.min(100, (event.clientY - bounds.top) / bounds.height * 100)),
    }
  }
  function select(end: Point) {
    const from = start.current
    if (!from) return
    setSelection({ left: Math.min(from.x, end.x), top: Math.min(from.y, end.y), right: Math.max(from.x, end.x), bottom: Math.max(from.y, end.y) })
  }
  function apply() {
    const source = image.current
    if (!source || !ready || selection.right <= selection.left || selection.bottom <= selection.top) return
    try {
      const x = Math.floor(source.naturalWidth * selection.left / 100)
      const y = Math.floor(source.naturalHeight * selection.top / 100)
      const width = Math.min(source.naturalWidth - x, Math.max(1, Math.round(source.naturalWidth * (selection.right - selection.left) / 100)))
      const height = Math.min(source.naturalHeight - y, Math.max(1, Math.round(source.naturalHeight * (selection.bottom - selection.top) / 100)))
      const canvas = document.createElement("canvas")
      canvas.width = width; canvas.height = height
      const context = canvas.getContext("2d")
      if (!context) throw new Error("Canvas unavailable")
      context.drawImage(source, x, y, width, height, 0, 0, width, height)
      onApply(canvas.toDataURL("image/png"))
    } catch { setError("Couldn’t crop this image.") }
  }
  return (
    <div className="editor-dialog-backdrop">
      <section className="editor-dialog" role="dialog" aria-modal="true" aria-labelledby="crop-title">
        <h2 id="crop-title">Crop image</h2>
        <p>Drag on the image to select an area, or enter its edges as percentages.</p>
        <div className="text-controls">
          {(["left", "top", "right", "bottom"] as const).map((edge) => (
            <label key={edge}>{edge}<input type="number" min="0" max="100" value={Math.round(selection[edge])} onChange={(event) => {
              const value = Number(event.target.value)
              if (Number.isFinite(value)) setSelection((current) => ({ ...current, [edge]: Math.max(0, Math.min(100, value)) }))
            }} /></label>
          ))}
        </div>
        <div className="crop-preview" onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          start.current = point(event)
          select(start.current)
        }} onPointerMove={(event) => { if (start.current) select(point(event)) }} onPointerUp={(event) => { select(point(event)); start.current = null }} onPointerCancel={() => { start.current = null }}>
          <img ref={image} src={src} crossOrigin="anonymous" alt="Image to crop" draggable={false} onLoad={() => setReady(true)} onError={() => setError("Couldn’t load the image.")} />
          <div className="crop-selection" style={{ left: `${selection.left}%`, top: `${selection.top}%`, width: `${Math.max(0, selection.right - selection.left)}%`, height: `${Math.max(0, selection.bottom - selection.top)}%` }} />
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="dialog-actions"><button className="tool-button" onClick={onCancel}>Cancel</button><button className="create-btn" disabled={!ready || selection.right <= selection.left || selection.bottom <= selection.top} onClick={apply}>Apply crop</button></div>
      </section>
    </div>
  )
}
