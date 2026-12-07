"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import useSWR from "swr"
import { ArrowLeft, Brush, Crop, Download, Eraser, Eye, FlipHorizontal2, Hand, ImagePlus, Layers, Move, Redo2, Save, SlidersHorizontal, Sparkles, Type, Undo2, Upload, ZoomIn, ZoomOut } from "lucide-react"
import { getProject, saveProject } from "@/app/actions/projects"
import type { ProjectAdjustments } from "@/lib/db/schema"

type Adjustment = keyof ProjectAdjustments
const defaults: ProjectAdjustments = { brightness: 100, contrast: 100, saturation: 100, warmth: 0, blur: 0 }

export default function PhotoEditor({ id }: { id: string }) {
  const router = useRouter()
  const fileInput = useRef<HTMLInputElement>(null)
  const { data: project, error, isLoading } = useSWR(["parreto-project", id], ([, projectId]) => getProject(projectId))
  const [photoData, setPhotoData] = useState<string | null>(null)
  const [projectTitle, setProjectTitle] = useState<string | null>(null)
  const [adjustments, setAdjustments] = useState<ProjectAdjustments>(defaults)
  const [cropMode, setCropMode] = useState(false)
  const [activeTool, setActiveTool] = useState("Move")
  const [toast, setToast] = useState("")
  const [zoom, setZoom] = useState(100)
  const [saving, setSaving] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const savedInitialValues = useRef(false)

  useEffect(() => {
    if (project && !savedInitialValues.current) {
      setAdjustments(project.adjustments)
      savedInitialValues.current = true
    }
  }, [project])

  const photo = photoData ?? project?.imageData ?? "/sample-photo.png"
  const projectName = projectTitle ?? project?.title ?? "Untitled project"
  const filter = useMemo(() => `brightness(${adjustments.brightness}%) contrast(${adjustments.contrast}%) saturate(${adjustments.saturation}%) sepia(${Math.max(0, adjustments.warmth)}%) hue-rotate(${Math.min(0, adjustments.warmth) * -0.5}deg) blur(${adjustments.blur}px)`, [adjustments])

  function update(key: Adjustment, value: number) { setAdjustments((current) => ({ ...current, [key]: value })) }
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
      const canvas = document.createElement("canvas")
      canvas.width = image.naturalWidth; canvas.height = image.naturalHeight
      const context = canvas.getContext("2d")
      if (!context) return
      context.filter = filter
      if (flipped) { context.translate(canvas.width, 0); context.scale(-1, 1) }
      context.drawImage(image, 0, 0)
      const link = document.createElement("a"); link.download = `${projectName || "parreto-export"}.png`; link.href = canvas.toDataURL("image/png"); link.click()
      showToast("Exported your edited image")
    }
    image.src = photo
  }
  function resetAdjustments() { setAdjustments(defaults); setCropMode(false) }

  if (error) return <main className="editor-loading"><p>This project isn&apos;t available in your account.</p><button className="create-btn" onClick={() => router.replace("/app")}>Back to projects</button></main>
  if (isLoading || !project) return <main className="editor-loading">Opening your project…</main>

  const tools = [
    { name: "Move", icon: Move }, { name: "Crop", icon: Crop }, { name: "Brush", icon: Brush }, { name: "Erase", icon: Eraser }, { name: "Text", icon: Type }, { name: "Hand", icon: Hand },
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
        <div className="editor-toolbar"><div className="editor-toolbar-left"><a href="/app" className="tool-button" aria-label="Back to projects"><ArrowLeft size={15} /></a><span className="editor-name">{projectName}</span></div><div className="editor-toolbar-right"><button className="tool-button" aria-label="Undo" onClick={resetAdjustments}><Undo2 size={15} /></button><button className="tool-button" aria-label="Redo" onClick={() => showToast("Nothing to redo yet")}><Redo2 size={15} /></button><button className={`tool-button ${flipped ? "active" : ""}`} aria-label="Flip image" onClick={() => setFlipped((value) => !value)}><FlipHorizontal2 size={15} /></button><button className="tool-button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(50, value - 10))}><ZoomOut size={15} /></button><span style={{ fontSize: 10, color: "#aab5ac", minWidth: 34, textAlign: "center" }}>{zoom}%</span><button className="tool-button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(150, value + 10))}><ZoomIn size={15} /></button></div></div>
        <div className="editor-main">
          <nav className="tool-rail" aria-label="Editor tools">{tools.map(({ name, icon: Icon }) => <button className={`rail-tool ${activeTool === name ? "active" : ""}`} key={name} title={name} aria-label={name} onClick={() => { setActiveTool(name); setCropMode(name === "Crop") }}><Icon size={18} /></button>)}<div style={{ height: 1, width: 32, background: "#4b554e", margin: "4px 0" }} /><button className="rail-tool" title="Add image" aria-label="Add image" onClick={() => fileInput.current?.click()}><ImagePlus size={18} /></button><input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden-input" onChange={(event) => { loadImage(event.target.files?.[0]); event.currentTarget.value = "" }} /></nav>
          <aside className="panels"><div className="panel-group"><h2 className="panel-title">Adjustments</h2>{sliders.map((slider) => <label key={slider.key} style={{ display: "block", marginBottom: 14 }}><span className="slider-label"><span>{slider.label}</span><output>{adjustments[slider.key]}{slider.unit}</output></span><input type="range" min={slider.min} max={slider.max} value={adjustments[slider.key]} onChange={(event) => update(slider.key, Number(event.target.value))} aria-label={slider.label} /></label>)}</div><div className="panel-group"><h2 className="panel-title">Looks</h2><select aria-label="Choose a look" onChange={(event) => { if (event.target.value === "mono") setAdjustments((current) => ({ ...current, saturation: 0 })); if (event.target.value === "warm") setAdjustments((current) => ({ ...current, warmth: 38, saturation: 112 })); if (event.target.value === "original") resetAdjustments() }}><option value="original">Original</option><option value="mono">Soft monochrome</option><option value="warm">Golden hour</option></select></div><div><h2 className="panel-title">Layers</h2><div className="layer-row"><span className="layer-swatch" /><Eye size={14} /><span>Image layer</span></div><button className="tool-button" style={{ paddingLeft: 2, marginTop: 7 }} onClick={() => showToast("Layer tools are coming soon")}><Layers size={14} /> Add layer</button></div></aside>
          <section className="canvas-area" aria-label="Image canvas"><div className="canvas-topline"><span>Canvas · {projectName}</span><span>RGB · 8 bit</span></div><div className="canvas-checker"><div className="canvas-frame" style={{ transform: `scale(${zoom / 100})` }}><img src={photo} alt="Image being edited" style={{ filter, transform: flipped ? "scaleX(-1)" : undefined }} />{cropMode && <div className="crop-outline" />}</div></div><div className="canvas-status"><span>{activeTool} tool {cropMode ? "· crop preview" : ""}</span><span>{zoom}% · 1 layer</span></div></section>
          <aside className="panels right-panel"><div className="panel-group"><h2 className="panel-title">Image</h2><div className="layer-row"><ImagePlus size={15} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{projectName}</span></div><label className="upload-area" onClick={() => fileInput.current?.click()}><Upload size={17} style={{ margin: "0 auto 6px" }} /><br />Click to replace image<br />PNG, JPEG or WebP · 5 MB max</label></div><div className="panel-group"><h2 className="panel-title">Quick actions</h2><button className="tool-button" style={{ width: "100%" }} onClick={() => { setAdjustments((current) => ({ ...current, contrast: 112, saturation: 108 })); showToast("A little extra sparkle added") }}><Sparkles size={15} /> Auto enhance</button><button className="tool-button" style={{ width: "100%" }} onClick={() => showToast("Background removal isn’t connected yet")}><SlidersHorizontal size={15} /> Remove background</button></div><div className="demo-disclaimer" style={{ background: "#3a423e", color: "#b8c4ba", marginTop: 0 }}>Your edits and images save with this project.</div></aside>
        </div>
      </section>
      {toast && <div className="toast-note" role="status">{toast}</div>}
    </main>
  )
}
