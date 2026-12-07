"use client"

import { useEffect, useRef, useState } from "react"

export default function TextModal({ src, onCancel, onApply }: {
  src: string
  onCancel: () => void
  onApply: (data: string) => void
}) {
  const [text, setText] = useState("")
  const [color, setColor] = useState("#ffffff")
  const [size, setSize] = useState(8)
  const [font, setFont] = useState("Arial")
  const [bold, setBold] = useState(false)
  const [position, setPosition] = useState({ x: 10, y: 10 })
  const [ready, setReady] = useState(false)
  const [error, setError] = useState("")
  const [displayWidth, setDisplayWidth] = useState(0)
  const image = useRef<HTMLImageElement>(null)

  useEffect(() => { setReady(false); setError("") }, [src])
  useEffect(() => {
    const element = image.current
    if (!element) return
    const observer = new ResizeObserver(() => setDisplayWidth(element.clientWidth))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  function apply() {
    const source = image.current
    if (!source || !ready || !text.trim()) return
    try {
      const canvas = document.createElement("canvas")
      canvas.width = source.naturalWidth
      canvas.height = source.naturalHeight
      const context = canvas.getContext("2d")
      if (!context) throw new Error("Canvas unavailable")
      context.drawImage(source, 0, 0)
      const pixels = canvas.width * size / 100
      context.font = `${bold ? "bold " : ""}${pixels}px ${font}`
      context.fillStyle = color
      context.textBaseline = "top"
      text.split("\n").forEach((line, index) => {
        context.fillText(line, canvas.width * position.x / 100, canvas.height * position.y / 100 + index * pixels * 1.2)
      })
      onApply(canvas.toDataURL("image/png"))
    } catch {
      setError("Couldn’t add text to this image.")
    }
  }

  return (
    <div className="editor-dialog-backdrop">
      <section className="editor-dialog" role="dialog" aria-modal="true" aria-labelledby="text-title">
        <h2 id="text-title">Add text</h2>
        <p>Click the image to position the text.</p>
        <div className="text-controls">
          <label>Text <textarea value={text} onChange={(event) => setText(event.target.value)} rows={2} /></label>
          <label>Font <select value={font} onChange={(event) => setFont(event.target.value)}><option>Arial</option><option>Georgia</option><option>Verdana</option><option>Courier New</option></select></label>
          <label>Size <input type="range" min="2" max="25" value={size} onChange={(event) => setSize(Number(event.target.value))} /></label>
          <label>Color <input type="color" value={color} onChange={(event) => setColor(event.target.value)} /></label>
          <label><input type="checkbox" checked={bold} onChange={(event) => setBold(event.target.checked)} /> Bold</label>
        </div>
        <div className="text-preview" onClick={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect()
          setPosition({ x: Math.max(0, Math.min(100, (event.clientX - bounds.left) / bounds.width * 100)), y: Math.max(0, Math.min(100, (event.clientY - bounds.top) / bounds.height * 100)) })
        }}>
          <img ref={image} src={src} crossOrigin="anonymous" alt="Click to position your text" draggable={false} onLoad={() => setReady(true)} onError={() => setError("Couldn’t load the image.")} />
          {text && <span style={{ left: `${position.x}%`, top: `${position.y}%`, color, fontFamily: font, fontWeight: bold ? "bold" : "normal", fontSize: `${size * displayWidth / 100}px` }}>{text}</span>}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="dialog-actions"><button className="tool-button" onClick={onCancel}>Cancel</button><button className="create-btn" disabled={!ready || !text.trim()} onClick={apply}>Apply text</button></div>
      </section>
    </div>
  )
}
