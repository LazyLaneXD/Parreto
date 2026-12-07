"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useParams, useSearchParams } from "next/navigation"
import { ArrowLeft, Brush, Crop, Download, Eraser, Eye, FlipHorizontal2, Hand, ImagePlus, Layers, Move, Redo2, Save, SlidersHorizontal, Sparkles, Type, Undo2, Upload, ZoomIn, ZoomOut } from "lucide-react"

type Adjustment = "brightness" | "contrast" | "saturation" | "warmth" | "blur"

export default function EditorPage() {
  const params = useParams<{ id: string }>()
  const searchParams = useSearchParams()
  const fileInput = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState("/sample-photo.png")
  const [projectName, setProjectName] = useState("Stillwater study")
  const [cropMode, setCropMode] = useState(false)
  const [activeTool, setActiveTool] = useState("Move")
  const [toast, setToast] = useState("")
  const [adjustments, setAdjustments] = useState<Record<Adjustment, number>>({ brightness: 100, contrast: 100, saturation: 100, warmth: 0, blur: 0 })
  const [zoom, setZoom] = useState(100)
  const [mobile, setMobile] = useState(false)

  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) {
      setMobile(true)
      window.location.replace("https://adeptly180.vercel.app")
    }
    const image = searchParams.get("image")
    const name = searchParams.get("name")
    if (image) setPhoto(image)
    if (name) setProjectName(name)
    else if (params.id && params.id !== "lake-study") setProjectName("Untitled project")
  }, [params.id, searchParams])

  const filter = useMemo(() => `brightness(${adjustments.brightness}%) contrast(${adjustments.contrast}%) saturate(${adjustments.saturation}%) sepia(${Math.max(0, adjustments.warmth)}%) hue-rotate(${Math.min(0, adjustments.warmth) * -0.5}deg) blur(${adjustments.blur}px)`, [adjustments])

  function update(key: Adjustment, value: number) { setAdjustments((current) => ({ ...current, [key]: value })) }
  function showToast(message: string) { setToast(message); window.setTimeout(() => setToast(""), 2400) }
  function loadImage(file?: File) {
    if (!file || !file.type.startsWith("image/")) return
    setPhoto(URL.createObjectURL(file)); setProjectName(file.name.replace(/\.[^.]+$/, "")); showToast("Image loaded into your canvas")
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
      context.drawImage(image, 0, 0)
      const link = document.createElement("a"); link.download = `${projectName || "parreto-export"}.png`; link.href = canvas.toDataURL("image/png"); link.click()
      showToast("Exported your edited image")
    }
    image.src = photo
  }
  function resetAdjustments() { setAdjustments({ brightness: 100, contrast: 100, saturation: 100, warmth: 0, blur: 0 }); setCropMode(false) }

  if (mobile) return <main className="mobile-redirect"><section><h1>Parreto is made for a bigger canvas.</h1><p>Opening Adept Office for you.</p></section></main>

  const tools = [
    { name: "Move", icon: Move }, { name: "Crop", icon: Crop }, { name: "Brush", icon: Brush }, { name: "Erase", icon: Eraser }, { name: "Text", icon: Type }, { name: "Hand", icon: Hand },
  ]
  const sliders: { key: Adjustment; label: string; min: number; max: number; default: number; unit: string }[] = [
    { key: "brightness", label: "Brightness", min: 40, max: 160, default: 100, unit: "%" },
    { key: "contrast", label: "Contrast", min: 40, max: 160, default: 100, unit: "%" },
    { key: "saturation", label: "Saturation", min: 0, max: 180, default: 100, unit: "%" },
    { key: "warmth", label: "Warmth", min: -100, max: 100, default: 0, unit: "" },
    { key: "blur", label: "Blur", min: 0, max: 12, default: 0, unit: "px" },
  ]

  return (
    <main className="app-shell">
      <header className="app-topbar" style={{ height: 56, background: "#303735", borderColor: "#444b47", color: "#f1f3f0" }}>
        <div className="app-top-left"><a href="/app" className="app-brand" style={{ color: "inherit", textDecoration: "none", fontSize: 15 }}><span className="brand-mark" style={{ width: 28, height: 28 }}>P</span>Parreto</a><span style={{ color: "#68736b" }}>/</span><input aria-label="Project name" value={projectName} onChange={(event) => setProjectName(event.target.value)} style={{ color: "#d8ded9", background: "transparent", border: 0, outline: 0, width: 190, fontSize: 12 }} /></div>
        <div className="app-top-right"><button className="tool-button" onClick={resetAdjustments}><Undo2 size={15} /> Reset</button><button className="tool-button" onClick={() => showToast("Changes are temporary in this demo")}><Save size={15} /> Save</button><button className="create-btn" style={{ padding: "9px 13px", fontSize: 11 }} onClick={exportImage}><Download size={15} /> Export</button></div>
      </header>
      <section className="editor">
        <div className="editor-toolbar"><div className="editor-toolbar-left"><a href="/app" className="tool-button" aria-label="Back to projects"><ArrowLeft size={15} /></a><span className="editor-name">{projectName}</span></div><div className="editor-toolbar-right"><button className="tool-button" aria-label="Undo" onClick={resetAdjustments}><Undo2 size={15} /></button><button className="tool-button" aria-label="Redo" onClick={() => showToast("Nothing to redo yet")}><Redo2 size={15} /></button><button className="tool-button" aria-label="Flip image"><FlipHorizontal2 size={15} /></button><button className="tool-button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(50, value - 10))}><ZoomOut size={15} /></button><span style={{ fontSize: 10, color: "#aab5ac", minWidth: 34, textAlign: "center" }}>{zoom}%</span><button className="tool-button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(150, value + 10))}><ZoomIn size={15} /></button></div></div>
        <div className="editor-main">
          <nav className="tool-rail" aria-label="Editor tools">{tools.map(({ name, icon: Icon }) => <button className={`rail-tool ${activeTool === name ? "active" : ""}`} key={name} title={name} aria-label={name} onClick={() => { setActiveTool(name); setCropMode(name === "Crop") }}><Icon size={18} /></button>)}<div style={{ height: 1, width: 32, background: "#4b554e", margin: "4px 0" }} /><button className="rail-tool" title="Add image" aria-label="Add image" onClick={() => fileInput.current?.click()}><ImagePlus size={18} /></button><input ref={fileInput} type="file" accept="image/*" className="hidden-input" onChange={(event) => loadImage(event.target.files?.[0])} /></nav>
          <aside className="panels"><div className="panel-group"><h2 className="panel-title">Adjustments</h2>{sliders.map((slider) => <label key={slider.key} style={{ display: "block", marginBottom: 14 }}><span className="slider-label"><span>{slider.label}</span><output>{adjustments[slider.key]}{slider.unit}</output></span><input type="range" min={slider.min} max={slider.max} value={adjustments[slider.key]} onChange={(event) => update(slider.key, Number(event.target.value))} aria-label={slider.label} /></label>)}</div><div className="panel-group"><h2 className="panel-title">Looks</h2><select aria-label="Choose a look" onChange={(event) => { if (event.target.value === "mono") setAdjustments((current) => ({ ...current, saturation: 0 })); if (event.target.value === "warm") setAdjustments((current) => ({ ...current, warmth: 38, saturation: 112 })); if (event.target.value === "original") resetAdjustments() }}><option value="original">Original</option><option value="mono">Soft monochrome</option><option value="warm">Golden hour</option></select></div><div><h2 className="panel-title">Layers</h2><div className="layer-row"><span className="layer-swatch" /><Eye size={14} /><span>Image layer</span></div><button className="tool-button" style={{ paddingLeft: 2, marginTop: 7 }} onClick={() => showToast("Layer created in this demo")}><Layers size={14} /> Add layer</button></div></aside>
          <section className="canvas-area" aria-label="Image canvas"><div className="canvas-topline"><span>Canvas · {projectName}</span><span>RGB · 8 bit</span></div><div className="canvas-checker"><div className="canvas-frame" style={{ transform: `scale(${zoom / 100})` }}><img src={photo} alt="Image being edited" style={{ filter }} />{cropMode && <div className="crop-outline" />}</div></div><div className="canvas-status"><span>{activeTool} tool {cropMode ? "· crop preview" : ""}</span><span>100% · 1 layer</span></div></section>
          <aside className="panels right-panel"><div className="panel-group"><h2 className="panel-title">Image</h2><div className="layer-row"><ImagePlus size={15} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{projectName}</span></div><label className="upload-area" onClick={() => fileInput.current?.click()}><Upload size={17} style={{ margin: "0 auto 6px" }} /><br />Click to replace image<br />JPG, PNG or WebP</label></div><div className="panel-group"><h2 className="panel-title">Quick actions</h2><button className="tool-button" style={{ width: "100%" }} onClick={() => { setAdjustments((current) => ({ ...current, contrast: 112, saturation: 108 })); showToast("A little extra sparkle added") }}><Sparkles size={15} /> Auto enhance</button><button className="tool-button" style={{ width: "100%" }} onClick={() => showToast("Background removal needs a connected service")}><SlidersHorizontal size={15} /> Remove background</button></div><div className="demo-disclaimer" style={{ background: "#3a423e", color: "#b8c4ba", marginTop: 0 }}>Editor tools are a local demo. Changes are not saved or synced.</div></aside>
        </div>
      </section>
      {toast && <div className="toast-note" role="status">{toast}</div>}
    </main>
  )
}
