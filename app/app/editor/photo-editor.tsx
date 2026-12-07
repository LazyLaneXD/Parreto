"use client"

import { useEffect, useMemo, useReducer, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import useSWR from "swr"
import { Check, X, ArrowLeft, Brush, Crop, Download, Eraser, FlipHorizontal2, ImagePlus, Redo2, Save, SlidersHorizontal, Sparkles, Type, Undo2, Upload, ZoomIn, ZoomOut } from "lucide-react"
import { getProject, saveProject } from "@/app/actions/projects"
import type { ProjectAdjustments } from "@/lib/db/schema"
import { historyReducer } from "@/lib/edit-history"
import TextModal from "./text-modal"
import CropModal from "./crop-modal"
import ImageToolsPanel from "./image-tools-panel"

function loadCanvas(src: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = "anonymous"
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas")
        canvas.width = image.naturalWidth; canvas.height = image.naturalHeight
        const context = canvas.getContext("2d")
        if (!context) throw new Error("Canvas unavailable")
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        resolve(canvas)
      } catch (reason) { reject(reason) }
    }
    image.onerror = reject
    image.src = src
  })
}

function removeBackground(canvas: HTMLCanvasElement, tolerance = 48) {
  const { width: w, height: h } = canvas
  const ctx = canvas.getContext("2d")!
  const img = ctx.getImageData(0, 0, w, h), d = img.data
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].map((i) => i * 4)
  const ref = [0, 1, 2].map((c) => corners.reduce((sum, i) => sum + d[i + c], 0) / 4)
  const close = (i: number) => Math.hypot(d[i] - ref[0], d[i + 1] - ref[1], d[i + 2] - ref[2]) <= tolerance
  const seen = new Uint8Array(w * h), stack: number[] = []
  let removed = 0
  const push = (x: number, y: number) => { const p = y * w + x; if (!seen[p] && close(p * 4)) { seen[p] = 1; stack.push(p) } }
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1) }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y) }
  while (stack.length) {
    const p = stack.pop()!, x = p % w, y = (p - x) / w
    d[p * 4 + 3] = 0
    removed++
    if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y)
    if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1)
  }
  ctx.putImageData(img, 0, 0)
  return removed
}

function DrawModal({ src, erase, onCancel, onApply }: { src: string; erase: boolean; onCancel: () => void; onApply: (data: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState(14)
  const [color, setColor] = useState("#c9f36b")
  const [eraser, setEraser] = useState(erase)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState("")
  const [undoStack, setUndoStack] = useState<string[]>([])
  const [redoStack, setRedoStack] = useState<string[]>([])
  const last = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    let live = true
    loadCanvas(src).then((source) => {
      const c = ref.current
      if (!live || !c) return
      c.width = source.width; c.height = source.height
      c.getContext("2d")!.drawImage(source, 0, 0)
      setReady(true)
    }).catch(() => { if (live) setError("Couldn’t load the image for drawing.") })
    return () => { live = false }
  }, [src])
  function pos(event: React.PointerEvent<HTMLCanvasElement>) {
    const c = ref.current!, r = c.getBoundingClientRect()
    return { x: (event.clientX - r.left) * (c.width / r.width), y: (event.clientY - r.top) * (c.height / r.height) }
  }
  function stroke(event: React.PointerEvent<HTMLCanvasElement>) {
    const c = ref.current!, ctx = c.getContext("2d")!, p = pos(event), from = last.current ?? p
    ctx.globalCompositeOperation = eraser ? "destination-out" : "source-over"
    ctx.strokeStyle = color; ctx.lineWidth = size * (c.width / c.getBoundingClientRect().width); ctx.lineCap = "round"; ctx.lineJoin = "round"
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(p.x + 0.01, p.y); ctx.stroke()
    last.current = p
  }
  function restore(data: string) {
    const canvas = ref.current
    if (!canvas) return
    const image = new Image()
    image.onload = () => {
      const context = canvas.getContext("2d")
      if (!context) { setError("Couldn’t restore the drawing."); return }
      context.globalCompositeOperation = "source-over"
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0)
      setReady(true)
    }
    image.onerror = () => { setError("Couldn’t restore the drawing."); setReady(true) }
    setReady(false)
    image.src = data
  }
  return (
    <div role="dialog" aria-modal="true" aria-label={eraser ? "Erase" : "Draw"} style={{ position: "fixed", inset: 0, zIndex: 100, background: "#000b", display: "grid", placeItems: "center", padding: 20 }}>
      <div style={{ background: "#303735", color: "#f1f3f0", borderRadius: 12, padding: 14, maxWidth: "96vw", maxHeight: "96vh", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", fontSize: 12 }}>
          <button className={`tool-button ${!eraser ? "active" : ""}`} onClick={() => setEraser(false)}><Brush size={15} /> Brush</button>
          <button className={`tool-button ${eraser ? "active" : ""}`} onClick={() => setEraser(true)}><Eraser size={15} /> Erase</button>
          <input type="color" value={color} onChange={(e) => { setColor(e.target.value); setEraser(false) }} aria-label="Brush color" />
          <label>Size <input type="range" min={2} max={80} value={size} onChange={(e) => setSize(Number(e.target.value))} style={{ width: 110 }} /></label>
          <button className="tool-button" disabled={!ready || !undoStack.length} onClick={() => {
            const canvas = ref.current
            if (!canvas) return
            setRedoStack((stack) => [...stack, canvas.toDataURL()])
            restore(undoStack[undoStack.length - 1])
            setUndoStack((stack) => stack.slice(0, -1))
          }}><Undo2 size={15} /> Undo</button>
          <button className="tool-button" disabled={!ready || !redoStack.length} onClick={() => {
            const canvas = ref.current
            if (!canvas) return
            setUndoStack((stack) => [...stack, canvas.toDataURL()])
            restore(redoStack[redoStack.length - 1])
            setRedoStack((stack) => stack.slice(0, -1))
          }}><Redo2 size={15} /> Redo</button>
          <span style={{ flex: 1 }} />
          <button className="tool-button" onClick={onCancel}><X size={15} /> Cancel</button>
          <button className="create-btn" disabled={!ready} style={{ padding: "9px 13px", fontSize: 11 }} onClick={() => ref.current && onApply(ref.current.toDataURL("image/png"))}><Check size={15} /> Apply</button>
        </div>
        {error && <p role="alert">{error}</p>}
        <canvas ref={ref} draggable={false}
          onPointerDown={(e) => { if (!ready) return; const snapshot = e.currentTarget.toDataURL(); setUndoStack((stack) => [...stack.slice(-19), snapshot]); setRedoStack([]); e.currentTarget.setPointerCapture(e.pointerId); last.current = null; stroke(e) }}
          onPointerMove={(e) => { if (ready && e.buttons) stroke(e) }}
          onPointerUp={() => { last.current = null }}
          style={{ maxWidth: "90vw", maxHeight: "75vh", touchAction: "none", cursor: "crosshair", background: "repeating-conic-gradient(#2d3430 0 25%, #272d2a 0 50%) 0 0/20px 20px", userSelect: "none" } as React.CSSProperties} />
      </div>
    </div>
  )
}

type Adjustment = keyof ProjectAdjustments
const defaults: ProjectAdjustments = { brightness: 100, contrast: 100, saturation: 100, warmth: 0, blur: 0 }

export default function PhotoEditor({ id }: { id: string }) {
  const router = useRouter()
  const fileInput = useRef<HTMLInputElement>(null)
  const { data: project, error, isLoading } = useSWR(["parreto-project", id], ([, projectId]) => getProject(projectId))
  const [projectTitle, setProjectTitle] = useState<string | null>(null)
  const [history, dispatch] = useReducer(historyReducer, { past: [], present: { photo: "/sample-photo.png", adjustments: defaults }, future: [] })
  const [cropping, setCropping] = useState(false)
  const [activeTool, setActiveTool] = useState("Image")
  const [toast, setToast] = useState("")
  const [zoom, setZoom] = useState(100)
  const [saving, setSaving] = useState(false)
  const [drawing, setDrawing] = useState<null | "Brush" | "Erase">(null)
  const [addingText, setAddingText] = useState(false)
  const [initialized, setInitialized] = useState(false)
  const savedInitialValues = useRef(false)

  useEffect(() => {
    if (project && !savedInitialValues.current) {
      dispatch({ type: "initialize", edit: { photo: project.imageData ?? "/sample-photo.png", adjustments: project.adjustments } })
      savedInitialValues.current = true
      setInitialized(true)
    }
  }, [project])

  const { photo, adjustments } = history.present
  const projectName = projectTitle ?? project?.title ?? "Untitled project"
  const filter = useMemo(() => `brightness(${adjustments.brightness}%) contrast(${adjustments.contrast}%) saturate(${adjustments.saturation}%) sepia(${Math.max(0, adjustments.warmth)}%) hue-rotate(${Math.min(0, adjustments.warmth) * -0.5}deg) blur(${adjustments.blur}px)`, [adjustments])

  function update(key: Adjustment, value: number) { dispatch({ type: "edit", group: `slider-${key}`, update: (current) => current.adjustments[key] === value ? current : ({ ...current, adjustments: { ...current.adjustments, [key]: value } }) }) }
  function setPhotoData(value: string) { dispatch({ type: "edit", update: (current) => ({ ...current, photo: value }) }) }
  function setAdjustments(update: (value: ProjectAdjustments) => ProjectAdjustments) { dispatch({ type: "edit", update: (current) => ({ ...current, adjustments: update(current.adjustments) }) }) }
  function showToast(message: string) { setToast(message); window.setTimeout(() => setToast(""), 2600) }
  function loadImage(file?: File) {
    if (!file) return
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
      showToast("Choose a PNG, JPEG, or WebP image under 5 MB")
      return
    }
    const reader = new FileReader()
    reader.onload = () => { setPhotoData(String(reader.result)); setProjectTitle(file.name.replace(/\.[^.]+$/, "") || "Imported image"); showToast("Image loaded into your canvas") }
    reader.onerror = () => showToast("We couldn’t read that image")
    reader.readAsDataURL(file)
  }
  async function save() {
    if (photo.startsWith("data:image/") && photo.length > 7_000_000) {
      showToast("Image is too large to save. Resize it and try again.")
      return
    }
    setSaving(true)
    try {
      await saveProject({ id, title: projectName, imageData: photo.startsWith("data:image/") ? photo : null, adjustments })
      showToast("Project saved to your account")
    } catch {
      showToast("Couldn’t save. Check your connection and try again.")
    } finally { setSaving(false) }
  }
  function exportImage() {
    const image = new Image()
    image.crossOrigin = "anonymous"
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas")
        canvas.width = image.naturalWidth; canvas.height = image.naturalHeight
        const context = canvas.getContext("2d")
        if (!context) throw new Error("Canvas unavailable")
        context.filter = filter
        context.drawImage(image, 0, 0)
        const link = document.createElement("a"); link.download = `${projectName || "parreto-export"}.png`; link.href = canvas.toDataURL("image/png"); link.click()
        showToast("Exported your edited image")
      } catch { showToast("Couldn’t export this image") }
    }
    image.onerror = () => showToast("Couldn’t load the image for export")
    image.src = photo
  }
  async function removeBg() {
    try {
      const canvas = await loadCanvas(photo)
      if (!removeBackground(canvas)) {
        showToast("No matching edge background found. Try the Color key tool.")
        return
      }
      setPhotoData(canvas.toDataURL("image/png"))
      showToast("Background removed")
    } catch { showToast("Couldn’t remove the background from this image") }
  }
  async function flipImage() {
    try {
      const canvas = await loadCanvas(photo)
      const context = canvas.getContext("2d")
      if (!context) throw new Error("Canvas unavailable")
      const copy = document.createElement("canvas")
      copy.width = canvas.width; copy.height = canvas.height
      copy.getContext("2d")?.drawImage(canvas, 0, 0)
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.translate(canvas.width, 0); context.scale(-1, 1); context.drawImage(copy, 0, 0)
      setPhotoData(canvas.toDataURL("image/png"))
    } catch { showToast("Couldn’t flip this image") }
  }
  function resetAdjustments() { setAdjustments(() => defaults) }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (drawing || addingText || cropping || !(event.metaKey || event.ctrlKey)) return
      const target = event.target as HTMLElement
      if (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return
      if (event.key.toLowerCase() === "z") { event.preventDefault(); dispatch({ type: event.shiftKey ? "redo" : "undo" }) }
      if (event.key.toLowerCase() === "y") { event.preventDefault(); dispatch({ type: "redo" }) }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [drawing, addingText, cropping])

  if (error) return <main className="editor-loading"><p>This project isn&apos;t available in your account.</p><button className="create-btn" onClick={() => router.replace("/app")}>Back to projects</button></main>
  if (isLoading || !project || !initialized) return <main className="editor-loading">Opening your project…</main>

  const tools = [
    { name: "Crop", icon: Crop }, { name: "Brush", icon: Brush }, { name: "Erase", icon: Eraser }, { name: "Text", icon: Type },
  ]
  const sliders: { key: Adjustment; label: string; min: number; max: number; unit: string }[] = [
    { key: "brightness", label: "Brightness", min: 40, max: 160, unit: "%" },
    { key: "contrast", label: "Contrast", min: 40, max: 160, unit: "%" },
    { key: "saturation", label: "Saturation", min: 0, max: 180, unit: "%" },
    { key: "warmth", label: "Warmth", min: -100, max: 100, unit: "" },
    { key: "blur", label: "Blur", min: 0, max: 12, unit: "px" },
  ]

  return (
    <main className="app-shell">
      <header className="app-topbar" style={{ height: 56, background: "#303735", borderColor: "#444b47", color: "#f1f3f0" }}>
        <div className="app-top-left"><a href="/app" className="app-brand" style={{ color: "inherit", textDecoration: "none", fontSize: 15 }}><span className="brand-mark" style={{ width: 28, height: 28 }}>P</span>Parreto</a><span style={{ color: "#68736b" }}>/</span><input aria-label="Project name" value={projectName} onChange={(event) => setProjectTitle(event.target.value)} style={{ color: "#d8ded9", background: "transparent", border: 0, outline: 0, width: 190, fontSize: 12 }} /></div>
        <div className="app-top-right"><button className="tool-button" onClick={resetAdjustments}><Undo2 size={15} /> Reset</button><button className="tool-button" onClick={() => void save()} disabled={saving}><Save size={15} /> {saving ? "Saving…" : "Save"}</button><button className="create-btn" style={{ padding: "9px 13px", fontSize: 11 }} onClick={exportImage}><Download size={15} /> Export</button></div>
      </header>
      <section className="editor">
        <div className="editor-toolbar"><div className="editor-toolbar-left"><a href="/app" className="tool-button" aria-label="Back to projects"><ArrowLeft size={15} /></a><span className="editor-name">{projectName}</span></div><div className="editor-toolbar-right"><button className="tool-button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!history.past.length} onClick={() => dispatch({ type: "undo" })}><Undo2 size={15} /> Undo</button><button className="tool-button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!history.future.length} onClick={() => dispatch({ type: "redo" })}><Redo2 size={15} /> Redo</button><button className="tool-button" aria-label="Flip image" onClick={() => void flipImage()}><FlipHorizontal2 size={15} /></button><button className="tool-button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(50, value - 10))}><ZoomOut size={15} /></button><span style={{ fontSize: 10, color: "#aab5ac", minWidth: 34, textAlign: "center" }}>{zoom}%</span><button className="tool-button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(150, value + 10))}><ZoomIn size={15} /></button></div></div>
        <div className="editor-main">
          <nav className="tool-rail" aria-label="Editor tools">{tools.map(({ name, icon: Icon }) => <button className={`rail-tool ${activeTool === name ? "active" : ""}`} key={name} title={name} aria-label={name} onClick={() => { setActiveTool(name); if (name === "Crop") setCropping(true); if (name === "Brush" || name === "Erase") setDrawing(name); if (name === "Text") setAddingText(true) }}><Icon size={18} /></button>)}<div style={{ height: 1, width: 32, background: "#4b554e", margin: "4px 0" }} /><button className="rail-tool" title="Replace image" aria-label="Replace image" onClick={() => fileInput.current?.click()}><ImagePlus size={18} /></button><input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden-input" onChange={(event) => { loadImage(event.target.files?.[0]); event.currentTarget.value = "" }} /></nav>
          <aside className="panels"><ImageToolsPanel photo={photo} onApply={(data, label) => { setPhotoData(data); setActiveTool(label); showToast(`${label} applied`) }} /><div className="panel-group"><h2 className="panel-title">Adjustments</h2>{sliders.map((slider) => <label key={slider.key} style={{ display: "block", marginBottom: 14 }}><span className="slider-label"><span>{slider.label}</span><output>{adjustments[slider.key]}{slider.unit}</output></span><input type="range" min={slider.min} max={slider.max} value={adjustments[slider.key]} onChange={(event) => update(slider.key, Number(event.target.value))} onPointerUp={() => dispatch({ type: "end-group" })} onKeyUp={() => dispatch({ type: "end-group" })} onBlur={() => dispatch({ type: "end-group" })} aria-label={slider.label} /></label>)}</div><div className="panel-group"><h2 className="panel-title">Looks</h2><select aria-label="Choose a look" onChange={(event) => { if (event.target.value === "mono") setAdjustments((current) => ({ ...current, saturation: 0 })); if (event.target.value === "warm") setAdjustments((current) => ({ ...current, warmth: 38, saturation: 112 })); if (event.target.value === "original") resetAdjustments() }}><option value="original">Original</option><option value="mono">Soft monochrome</option><option value="warm">Golden hour</option></select></div></aside>
          <section className="canvas-area" aria-label="Image canvas"><div className="canvas-topline"><span>Canvas · {projectName}</span><span>RGB · 8 bit</span></div><div className="canvas-checker"><div className="canvas-frame" style={{ transform: `scale(${zoom / 100})` }}><img src={photo} draggable={false} alt="Image being edited" style={{ filter }} /></div></div><div className="canvas-status"><span>{activeTool} tool</span><span>{zoom}% · 1 image</span></div></section>
          <aside className="panels right-panel"><div className="panel-group"><h2 className="panel-title">Image</h2><div className="layer-row"><ImagePlus size={15} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{projectName}</span></div><label className="upload-area" onClick={() => fileInput.current?.click()}><Upload size={17} style={{ margin: "0 auto 6px" }} /><br />Click to replace image<br />PNG, JPEG or WebP · 5 MB max</label></div><div className="panel-group"><h2 className="panel-title">Quick actions</h2><button className="tool-button" style={{ width: "100%" }} onClick={() => { setAdjustments((current) => ({ ...current, contrast: 112, saturation: 108 })); showToast("A little extra sparkle added") }}><Sparkles size={15} /> Auto enhance</button><button className="tool-button" style={{ width: "100%" }} onClick={() => void removeBg()}><SlidersHorizontal size={15} /> Remove background</button></div><div className="demo-disclaimer" style={{ background: "#3a423e", color: "#b8c4ba", marginTop: 0 }}>Your edits and images save with this project.</div></aside>
        </div>
      </section>
      {drawing && <DrawModal src={photo} erase={drawing === "Erase"} onCancel={() => setDrawing(null)} onApply={(data) => { setPhotoData(data); setDrawing(null); showToast("Drawing applied") }} />}
      {addingText && <TextModal src={photo} onCancel={() => setAddingText(false)} onApply={(data) => { setPhotoData(data); setAddingText(false); showToast("Text added") }} />}
      {cropping && <CropModal src={photo} onCancel={() => setCropping(false)} onApply={(data) => { setPhotoData(data); setCropping(false); showToast("Image cropped") }} />}
      {toast && <div className="toast-note" role="status">{toast}</div>}
    </main>
  )
}
