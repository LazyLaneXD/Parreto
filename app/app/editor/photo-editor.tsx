"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import useSWR from "swr"
import { ArrowDown, ArrowLeft, ArrowUp, Brush, Check, Crop, Download, Eraser, Eye, EyeOff, FlipHorizontal2, Hand, ImagePlus, Layers, LoaderCircle, Move, Redo2, Save, Search, SlidersHorizontal, Sparkles, Trash2, Type, Undo2, Upload, X, ZoomIn, ZoomOut } from "lucide-react"
import { getProject, saveProject } from "@/app/actions/projects"
import type { EditorAttribution, EditorLayer, EditorStroke, ProjectAdjustments } from "@/lib/db/schema"
import { removeImageBackground } from "./background-removal"
import EditorCanvas, { type CanvasPoint, type CropSelection } from "./editor-canvas"
import ImageSearchDialog, { type CommonsImage } from "./image-search-dialog"

type AdjustmentKey = "brightness" | "contrast" | "saturation" | "warmth" | "blur"
type EditorDocument = { photo: string; adjustments: ProjectAdjustments }
type Tool = "Move" | "Crop" | "Brush" | "Erase" | "Text" | "Hand"
type Gesture =
  | { type: "paint"; layerId: string; strokeIndex: number }
  | { type: "crop"; start: CanvasPoint }
  | { type: "move"; layerId: string; start: CanvasPoint; initial: CanvasPoint; checkpointed: boolean }
  | { type: "pan"; start: CanvasPoint; initial: CanvasPoint }

const defaults: ProjectAdjustments = { brightness: 100, contrast: 100, saturation: 100, warmth: 0, blur: 0, flipped: false, layers: [] }
const adjustmentSliders: { key: AdjustmentKey; label: string; min: number; max: number; unit: string }[] = [
  { key: "brightness", label: "Brightness", min: 40, max: 160, unit: "%" },
  { key: "contrast", label: "Contrast", min: 40, max: 160, unit: "%" },
  { key: "saturation", label: "Saturation", min: 0, max: 180, unit: "%" },
  { key: "warmth", label: "Warmth", min: -100, max: 100, unit: "" },
  { key: "blur", label: "Blur", min: 0, max: 12, unit: "px" },
]

async function rasterizeImage(blob: Blob, maxDimension: number, quality = 0.88) {
  const bitmap = await createImageBitmap(blob)
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Your browser couldn’t prepare this image.")
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  return { data: canvas.toDataURL("image/webp", quality), width, height }
}

function newId() { return crypto.randomUUID() }

export default function PhotoEditor({ id }: { id: string }) {
  const router = useRouter()
  const replaceFileInput = useRef<HTMLInputElement>(null)
  const addFileInput = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const documentRef = useRef<EditorDocument | null>(null)
  const loadedProjectId = useRef<string | null>(null)
  const historyRef = useRef<{ undo: EditorDocument[]; redo: EditorDocument[] }>({ undo: [], redo: [] })
  const gestureRef = useRef<Gesture | null>(null)
  const toastTimer = useRef<number | null>(null)
  const { data: project, error, isLoading } = useSWR(["parreto-project", id], ([, projectId]) => getProject(projectId))
  const [documentState, setDocumentState] = useState<EditorDocument | null>(null)
  const [projectTitle, setProjectTitle] = useState<string | null>(null)
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null)
  const [historyStatus, setHistoryStatus] = useState({ undo: 0, redo: 0 })
  const [activeTool, setActiveTool] = useState<Tool>("Move")
  const [cropSelection, setCropSelection] = useState<CropSelection | null>(null)
  const [zoom, setZoom] = useState(100)
  const [pan, setPan] = useState<CanvasPoint>({ x: 0, y: 0 })
  const [brushSize, setBrushSize] = useState(24)
  const [brushColor, setBrushColor] = useState("#c9f36b")
  const [textColor, setTextColor] = useState("#ffffff")
  const [textValue, setTextValue] = useState("Your text")
  const [textSize, setTextSize] = useState(72)
  const [toast, setToast] = useState("")
  const [saving, setSaving] = useState(false)
  const [backgroundRemoving, setBackgroundRemoving] = useState(false)
  const [modelProgress, setModelProgress] = useState<number | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [layerImporting, setLayerImporting] = useState(false)

  useEffect(() => {
    if (!project || loadedProjectId.current === project.id) return
    const loaded: EditorDocument = {
      photo: project.imageData ?? "/sample-photo.png",
      adjustments: { ...defaults, ...project.adjustments, layers: project.adjustments.layers ?? [] },
    }
    loadedProjectId.current = project.id
    documentRef.current = loaded
    setDocumentState(loaded)
    setProjectTitle(project.title)
    setSelectedLayerId(null)
    historyRef.current = { undo: [], redo: [] }
    setHistoryStatus({ undo: 0, redo: 0 })
  }, [project])

  useEffect(() => {
    if (selectedLayerId && !documentState?.adjustments.layers.some((layer) => layer.id === selectedLayerId)) setSelectedLayerId(null)
  }, [documentState, selectedLayerId])

  const current = documentState
  const adjustments = current?.adjustments ?? defaults
  const photo = current?.photo ?? project?.imageData ?? "/sample-photo.png"
  const projectName = projectTitle ?? project?.title ?? "Untitled project"
  const layers = adjustments.layers
  const selectedLayer = layers.find((layer) => layer.id === selectedLayerId) ?? null

  function replaceDocument(next: EditorDocument) {
    documentRef.current = next
    setDocumentState(next)
  }

  function updateDocument(updater: (document: EditorDocument) => EditorDocument) {
    const existing = documentRef.current
    if (existing) replaceDocument(updater(existing))
  }

  function checkpoint() {
    const existing = documentRef.current
    if (!existing) return
    const undo = [...historyRef.current.undo, existing].slice(-60)
    historyRef.current = { undo, redo: [] }
    setHistoryStatus({ undo: undo.length, redo: 0 })
  }

  function commitDocument(updater: (document: EditorDocument) => EditorDocument) {
    checkpoint()
    updateDocument(updater)
  }

  function undo() {
    const previous = historyRef.current.undo.at(-1)
    const existing = documentRef.current
    if (!previous || !existing) return
    const undo = historyRef.current.undo.slice(0, -1)
    const redo = [...historyRef.current.redo, existing]
    historyRef.current = { undo, redo }
    setHistoryStatus({ undo: undo.length, redo: redo.length })
    replaceDocument(previous)
  }

  function redo() {
    const next = historyRef.current.redo.at(-1)
    const existing = documentRef.current
    if (!next || !existing) return
    const redo = historyRef.current.redo.slice(0, -1)
    const undo = [...historyRef.current.undo, existing].slice(-60)
    historyRef.current = { undo, redo }
    setHistoryStatus({ undo: undo.length, redo: redo.length })
    replaceDocument(next)
  }

  function showToast(message: string) {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(""), 3000)
  }

  function updateAdjustment(key: AdjustmentKey, value: number) {
    updateDocument((document) => ({ ...document, adjustments: { ...document.adjustments, [key]: value } }))
  }

  function resetAdjustments() {
    commitDocument((document) => ({ ...document, adjustments: { ...defaults, layers: document.adjustments.layers, flipped: document.adjustments.flipped } }))
    showToast("Image adjustments reset")
  }

  function addPaintLayer() {
    if (layers.length >= 24) return showToast("This project has reached its layer limit")
    const layer: EditorLayer = { id: newId(), name: `Paint ${layers.filter((item) => item.type === "paint").length + 1}`, type: "paint", visible: true, opacity: 1, strokes: [] }
    commitDocument((document) => ({ ...document, adjustments: { ...document.adjustments, layers: [...document.adjustments.layers, layer] } }))
    setSelectedLayerId(layer.id)
    setActiveTool("Brush")
  }

  function addImageLayer(image: { data: string; width: number; height: number }, name: string, attribution?: EditorAttribution) {
    if (layers.length >= 24) return showToast("This project has reached its layer limit")
    if (image.data.length > 2_500_000) return showToast("That image is too large to add as a layer")
    const canvas = canvasRef.current
    const baseWidth = canvas?.width ?? image.width
    const baseHeight = canvas?.height ?? image.height
    let width = 0.46
    let height = width * image.height / image.width * baseWidth / baseHeight
    if (height > 0.68) {
      height = 0.68
      width = height * image.width / image.height * baseHeight / baseWidth
    }
    const layer: EditorLayer = {
      id: newId(), name: name.slice(0, 100), type: "image", visible: true, opacity: 1,
      x: (1 - width) / 2, y: (1 - height) / 2, width, height, imageData: image.data, attribution,
    }
    commitDocument((document) => ({ ...document, adjustments: { ...document.adjustments, layers: [...document.adjustments.layers, layer] } }))
    setSelectedLayerId(layer.id)
    setActiveTool("Move")
  }

  async function replaceBaseImage(file?: File) {
    if (!file) return
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
      showToast("Choose a PNG, JPEG, or WebP image under 5 MB")
      return
    }
    try {
      const image = await rasterizeImage(file, 2800, 0.9)
      commitDocument((document) => ({ ...document, photo: image.data, adjustments: { ...defaults, layers: [], flipped: false } }))
      setSelectedLayerId(null)
      setProjectTitle(file.name.replace(/\.[^.]+$/, "").slice(0, 120) || "Imported image")
      setCropSelection(null)
      setActiveTool("Move")
      showToast("Image replaced on your canvas")
    } catch {
      showToast("We couldn’t prepare that image")
    }
  }

  async function addLocalImageLayer(file?: File) {
    if (!file) return
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
      showToast("Choose a PNG, JPEG, or WebP image under 5 MB")
      return
    }
    setLayerImporting(true)
    try {
      const image = await rasterizeImage(file, 1600, 0.82)
      addImageLayer(image, file.name.replace(/\.[^.]+$/, "") || "Image layer")
    } catch {
      showToast("We couldn’t add that image")
    } finally { setLayerImporting(false) }
  }

  async function addCommonsImage(result: CommonsImage) {
    try {
      const response = await fetch(`/api/image-search?media=${encodeURIComponent(result.thumbUrl)}`)
      if (!response.ok) throw new Error("Couldn’t import this Commons image")
      const image = await rasterizeImage(await response.blob(), 1600, 0.84)
      const attribution = { author: result.author, license: result.license, licenseUrl: result.licenseUrl, pageUrl: result.pageUrl }
      addImageLayer(image, result.title, attribution)
      showToast("Image added with its Commons attribution")
      return true
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Couldn’t import this image")
      return false
    }
  }

  async function removeBackground() {
    if (!current || backgroundRemoving) return
    setBackgroundRemoving(true)
    setModelProgress(null)
    try {
      const transparentImage = await removeImageBackground(current.photo, (progress) => setModelProgress(progress))
      checkpoint()
      updateDocument((document) => ({ ...document, photo: transparentImage }))
      showToast("Background removed on this device")
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Background removal couldn’t finish")
    } finally {
      setBackgroundRemoving(false)
      setModelProgress(null)
    }
  }

  async function save() {
    const document = documentRef.current
    if (!document) return
    setSaving(true)
    try {
      await saveProject({ id, title: projectName, imageData: document.photo.startsWith("data:image/") ? document.photo : null, adjustments: document.adjustments })
      showToast("Project saved to your account")
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Couldn’t save. Check your connection and try again.")
    } finally { setSaving(false) }
  }

  function downloadImage(selection: CropSelection | null = null) {
    const source = canvasRef.current
    if (!source?.width || !source.height) return showToast("The canvas is still loading")
    const x = selection ? Math.round(selection.x * source.width) : 0
    const y = selection ? Math.round(selection.y * source.height) : 0
    const width = selection ? Math.max(1, Math.round(selection.width * source.width)) : source.width
    const height = selection ? Math.max(1, Math.round(selection.height * source.height)) : source.height
    const output = document.createElement("canvas")
    output.width = width
    output.height = height
    const context = output.getContext("2d")
    if (!context) return showToast("Your browser couldn’t export this canvas")
    context.drawImage(source, x, y, width, height, 0, 0, width, height)
    output.toBlob((blob) => {
      if (!blob) return showToast("Your browser couldn’t export this canvas")
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.download = `${projectName.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-|-$/g, "") || "parreto-export"}.png`
      link.href = url
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      showToast("Exported your edited image")
    }, "image/png")
  }

  function beginCrop() {
    setActiveTool("Crop")
    setCropSelection((selection) => selection ?? { x: 0.08, y: 0.08, width: 0.84, height: 0.84 })
  }

  function applyCrop() {
    const canvas = canvasRef.current
    if (!canvas || !cropSelection || cropSelection.width < 0.03 || cropSelection.height < 0.03) return showToast("Drag a crop area across the canvas first")
    const x = Math.round(cropSelection.x * canvas.width)
    const y = Math.round(cropSelection.y * canvas.height)
    const width = Math.max(1, Math.round(cropSelection.width * canvas.width))
    const height = Math.max(1, Math.round(cropSelection.height * canvas.height))
    const output = document.createElement("canvas")
    output.width = width
    output.height = height
    const context = output.getContext("2d")
    if (!context) return showToast("Your browser couldn’t crop this image")
    context.drawImage(canvas, x, y, width, height, 0, 0, width, height)
    const croppedImage = output.toDataURL("image/webp", 0.92)
    checkpoint()
    updateDocument((document) => ({ ...document, photo: croppedImage, adjustments: { ...defaults } }))
    setSelectedLayerId(null)
    setCropSelection(null)
    setActiveTool("Move")
    setPan({ x: 0, y: 0 })
    showToast("Crop applied. Undo restores the previous layers.")
  }

  function cancelCrop() {
    setCropSelection(null)
    setActiveTool("Move")
  }

  function addTextAt(point: CanvasPoint) {
    const text = textValue.trim().slice(0, 1000)
    if (!text) return showToast("Enter text in Tool options before placing it")
    if (layers.length >= 24) return showToast("This project has reached its layer limit")
    const layer: EditorLayer = { id: newId(), name: text.split("\n")[0].slice(0, 50) || "Text", type: "text", visible: true, opacity: 1, text, color: textColor, fontSize: textSize, x: point.x, y: point.y }
    commitDocument((document) => ({ ...document, adjustments: { ...document.adjustments, layers: [...document.adjustments.layers, layer] } }))
    setSelectedLayerId(layer.id)
    setActiveTool("Move")
    showToast("Text layer placed")
  }

  function findLayerAt(point: CanvasPoint) {
    const canvas = canvasRef.current
    return [...layers].reverse().find((layer) => {
      if (!layer.visible) return false
      if (layer.type === "image") return point.x >= (layer.x ?? 0) && point.x <= (layer.x ?? 0) + (layer.width ?? 0.4) && point.y >= (layer.y ?? 0) && point.y <= (layer.y ?? 0) + (layer.height ?? 0.4)
      if (layer.type === "text") {
        const width = Math.min(0.9, (layer.text?.length ?? 1) * (layer.fontSize ?? 64) * 0.62 / (canvas?.width ?? 1200))
        const height = (layer.fontSize ?? 64) * 1.25 / (canvas?.height ?? 800)
        return point.x >= (layer.x ?? 0) && point.x <= (layer.x ?? 0) + width && point.y >= (layer.y ?? 0) && point.y <= (layer.y ?? 0) + height
      }
      return false
    })
  }

  function handlePointerDown(point: CanvasPoint) {
    if (!current) return
    if (activeTool === "Crop") {
      gestureRef.current = { type: "crop", start: point }
      setCropSelection({ x: point.x, y: point.y, width: 0.001, height: 0.001 })
      return
    }
    if (activeTool === "Hand") {
      gestureRef.current = { type: "pan", start: point, initial: pan }
      return
    }
    if (activeTool === "Text") {
      addTextAt(point)
      return
    }
    if (activeTool === "Brush" || activeTool === "Erase") {
      let target = selectedLayer?.type === "paint" ? selectedLayer : null
      if (!target) target = { id: newId(), name: `Paint ${layers.filter((layer) => layer.type === "paint").length + 1}`, type: "paint", visible: true, opacity: 1, strokes: [] }
      const stroke: EditorStroke = { points: [point], size: brushSize, color: brushColor, erase: activeTool === "Erase" }
      const strokes = [...(target.strokes ?? []), stroke]
      const nextLayer = { ...target, visible: true, strokes }
      checkpoint()
      updateDocument((document) => ({ ...document, adjustments: { ...document.adjustments, layers: document.adjustments.layers.some((layer) => layer.id === target!.id) ? document.adjustments.layers.map((layer) => layer.id === target!.id ? nextLayer : layer) : [...document.adjustments.layers, nextLayer] } }))
      setSelectedLayerId(target.id)
      gestureRef.current = { type: "paint", layerId: target.id, strokeIndex: strokes.length - 1 }
      return
    }
    const hit = findLayerAt(point)
    if (!hit) { setSelectedLayerId(null); return }
    setSelectedLayerId(hit.id)
    gestureRef.current = { type: "move", layerId: hit.id, start: point, initial: { x: hit.x ?? 0.2, y: hit.y ?? 0.2 }, checkpointed: false }
  }

  function handlePointerMove(point: CanvasPoint) {
    const gesture = gestureRef.current
    if (!gesture) return
    if (gesture.type === "crop") {
      const x = Math.min(gesture.start.x, point.x)
      const y = Math.min(gesture.start.y, point.y)
      setCropSelection({ x, y, width: Math.abs(point.x - gesture.start.x), height: Math.abs(point.y - gesture.start.y) })
    } else if (gesture.type === "pan") {
      const canvas = canvasRef.current
      const scale = zoom / 100
      setPan({ x: gesture.initial.x + (point.x - gesture.start.x) * (canvas?.width ?? 800) * scale, y: gesture.initial.y + (point.y - gesture.start.y) * (canvas?.height ?? 600) * scale })
    } else if (gesture.type === "paint") {
      updateDocument((document) => ({
        ...document,
        adjustments: {
          ...document.adjustments,
          layers: document.adjustments.layers.map((layer) => {
            if (layer.id !== gesture.layerId || layer.type !== "paint") return layer
            const strokes = [...(layer.strokes ?? [])]
            const stroke = strokes[gesture.strokeIndex]
            if (!stroke || stroke.points.length >= 2500) return layer
            strokes[gesture.strokeIndex] = { ...stroke, points: [...stroke.points, point] }
            return { ...layer, strokes }
          }),
        },
      }))
    } else if (gesture.type === "move") {
      if (!gesture.checkpointed) {
        checkpoint()
        gesture.checkpointed = true
      }
      updateDocument((document) => ({
        ...document,
        adjustments: {
          ...document.adjustments,
          layers: document.adjustments.layers.map((layer) => layer.id === gesture.layerId ? { ...layer, x: Math.max(-0.5, Math.min(1, gesture.initial.x + point.x - gesture.start.x)), y: Math.max(-0.5, Math.min(1, gesture.initial.y + point.y - gesture.start.y)) } : layer),
        },
      }))
    }
  }

  function handlePointerUp() { gestureRef.current = null }

  function mutateLayer(id: string, updater: (layer: EditorLayer) => EditorLayer) {
    commitDocument((document) => ({ ...document, adjustments: { ...document.adjustments, layers: document.adjustments.layers.map((layer) => layer.id === id ? updater(layer) : layer) } }))
  }

  function reorderLayer(id: string, direction: -1 | 1) {
    commitDocument((document) => {
      const next = [...document.adjustments.layers]
      const index = next.findIndex((layer) => layer.id === id)
      const target = index + direction
      if (index < 0 || target < 0 || target >= next.length) return document
      ;[next[index], next[target]] = [next[target], next[index]]
      return { ...document, adjustments: { ...document.adjustments, layers: next } }
    })
  }

  if (error) return <main className="editor-loading"><p>This project isn&apos;t available in your account.</p><button className="create-btn" type="button" onClick={() => router.replace("/app")}>Back to projects</button></main>
  if (isLoading || !project || !current) return <main className="editor-loading">Opening your project…</main>

  const tools = [
    { name: "Move" as const, icon: Move }, { name: "Crop" as const, icon: Crop }, { name: "Brush" as const, icon: Brush }, { name: "Erase" as const, icon: Eraser }, { name: "Text" as const, icon: Type }, { name: "Hand" as const, icon: Hand },
  ]

  return (
    <main className="app-shell">
      <header className="app-topbar editor-app-topbar">
        <div className="app-top-left"><a href="/app" className="app-brand" aria-label="Parreto projects"><span className="brand-mark">P</span>Parreto</a><span className="editor-crumb">/</span><input aria-label="Project name" value={projectName} maxLength={120} onChange={(event) => setProjectTitle(event.target.value)} /></div>
        <div className="app-top-right"><button className="tool-button" type="button" onClick={resetAdjustments}><Undo2 size={15} /> Reset</button><button className="tool-button" type="button" onClick={() => void save()} disabled={saving}><Save size={15} /> {saving ? "Saving…" : "Save"}</button><button className="create-btn" type="button" onClick={() => downloadImage()}><Download size={15} /> Export</button></div>
      </header>
      <section className="editor">
        <div className="editor-toolbar">
          <div className="editor-toolbar-left"><a href="/app" className="tool-button" aria-label="Back to projects"><ArrowLeft size={15} /></a><span className="editor-name">{projectName}</span></div>
          <div className="editor-toolbar-right">
            <button className="tool-button" type="button" aria-label="Undo" title="Undo" onClick={undo} disabled={!historyStatus.undo}><Undo2 size={15} /></button>
            <button className="tool-button" type="button" aria-label="Redo" title="Redo" onClick={redo} disabled={!historyStatus.redo}><Redo2 size={15} /></button>
            <button className={`tool-button ${adjustments.flipped ? "active" : ""}`} type="button" aria-label="Flip image horizontally" title="Flip image" onClick={() => commitDocument((document) => ({ ...document, adjustments: { ...document.adjustments, flipped: !document.adjustments.flipped } }))}><FlipHorizontal2 size={15} /></button>
            <button className="tool-button" type="button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(50, value - 10))}><ZoomOut size={15} /></button><span className="zoom-value">{zoom}%</span><button className="tool-button" type="button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(150, value + 10))}><ZoomIn size={15} /></button>
            {activeTool === "Crop" && <><button className="tool-button crop-apply" type="button" onClick={applyCrop}><Check size={14} /> Apply</button><button className="tool-button" type="button" onClick={cancelCrop} aria-label="Cancel crop"><X size={15} /></button></>}
          </div>
        </div>
        <div className="editor-main">
          <nav className="tool-rail" aria-label="Editor tools">
            {tools.map(({ name, icon: Icon }) => <button className={`rail-tool ${activeTool === name ? "active" : ""}`} key={name} type="button" title={name} aria-label={name} aria-pressed={activeTool === name} onClick={() => name === "Crop" ? beginCrop() : (setActiveTool(name), setCropSelection(null))}><Icon size={18} /></button>)}
            <div className="rail-divider" />
            <button className="rail-tool" type="button" title="Add image layer" aria-label="Add image layer from file" onClick={() => addFileInput.current?.click()} disabled={layerImporting}>{layerImporting ? <LoaderCircle size={17} className="spin" /> : <ImagePlus size={18} />}</button>
            <button className="rail-tool" type="button" title="Search web images" aria-label="Search Wikimedia Commons images" onClick={() => setSearchOpen(true)}><Search size={18} /></button>
            <input ref={addFileInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden-input" onChange={(event) => { void addLocalImageLayer(event.target.files?.[0]); event.currentTarget.value = "" }} />
            <input ref={replaceFileInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden-input" onChange={(event) => { void replaceBaseImage(event.target.files?.[0]); event.currentTarget.value = "" }} />
          </nav>

          <aside className="panels editor-left-panel">
            <div className="panel-group">
              <h2 className="panel-title">Adjustments</h2>
              {adjustmentSliders.map((slider) => <label className="editor-slider" key={slider.key}><span className="slider-label"><span>{slider.label}</span><output>{adjustments[slider.key]}{slider.unit}</output></span><input type="range" min={slider.min} max={slider.max} value={adjustments[slider.key]} onPointerDown={checkpoint} onKeyDown={(event) => { if (!event.repeat) checkpoint() }} onChange={(event) => updateAdjustment(slider.key, Number(event.target.value))} aria-label={slider.label} /></label>)}
              <select aria-label="Choose a look" value="custom" onChange={(event) => {
                if (event.target.value === "mono") commitDocument((document) => ({ ...document, adjustments: { ...document.adjustments, saturation: 0 } }))
                if (event.target.value === "warm") commitDocument((document) => ({ ...document, adjustments: { ...document.adjustments, warmth: 38, saturation: 112 } }))
                if (event.target.value === "original") resetAdjustments()
              }}><option value="custom">Custom look</option><option value="original">Original</option><option value="mono">Soft monochrome</option><option value="warm">Golden hour</option></select>
            </div>

            <div className="panel-group">
              <h2 className="panel-title">Tool options · {activeTool}</h2>
              {(activeTool === "Brush" || activeTool === "Erase") && <>
                <label className="editor-slider"><span className="slider-label"><span>Size</span><output>{brushSize}px</output></span><input type="range" min="2" max="160" value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))} aria-label="Brush size" /></label>
                {activeTool === "Brush" && <label className="color-control"><span>Brush color</span><input type="color" value={brushColor} onChange={(event) => setBrushColor(event.target.value)} /></label>}
                <p className="panel-hint">{activeTool === "Erase" ? "Erase pixels on the selected paint layer; other visible layers remain intact." : "Paint directly onto the selected paint layer."}</p>
              </>}
              {activeTool === "Text" && <>
                <label className="text-control">Text<input value={textValue} maxLength={1000} onChange={(event) => setTextValue(event.target.value)} /></label>
                <label className="editor-slider"><span className="slider-label"><span>Size</span><output>{textSize}px</output></span><input type="range" min="18" max="240" value={textSize} onChange={(event) => setTextSize(Number(event.target.value))} aria-label="Text size" /></label>
                <label className="color-control"><span>Text color</span><input type="color" value={textColor} onChange={(event) => setTextColor(event.target.value)} /></label>
                <p className="panel-hint">Click the canvas to place a new text layer.</p>
              </>}
              {activeTool === "Crop" && <p className="panel-hint">Drag across the canvas to select a crop. Applying commits the visible composition; Undo restores the previous layers.</p>}
              {activeTool === "Move" && <p className="panel-hint">Select an image or text layer on the canvas, then drag to move it.</p>}
              {activeTool === "Hand" && <p className="panel-hint">Drag the canvas to pan around while zoomed in.</p>}
            </div>

            <div className="layers-panel">
              <div className="layers-heading"><h2 className="panel-title">Layers <span>{layers.length + 1}</span></h2><button className="icon-btn" type="button" aria-label="Add paint layer" title="Add paint layer" onClick={addPaintLayer}><Layers size={15} /></button></div>
              <button className={`layer-row base-layer ${selectedLayerId === "base" ? "selected" : ""}`} type="button" onClick={() => setSelectedLayerId("base")} aria-label="Select base image layer"><span className="layer-swatch" /><span className="layer-name">{projectName}</span><span className="layer-lock">Base</span></button>
              {[...layers].reverse().map((layer) => (
                <div className={`layer-row editor-layer-row ${selectedLayerId === layer.id ? "selected" : ""}`} key={layer.id}>
                  <button className="layer-select" type="button" onClick={() => setSelectedLayerId(layer.id)} title={`Select ${layer.name}`}><span className={`layer-type-mark ${layer.type}`} /> <span className="layer-name">{layer.name || "Untitled layer"}</span></button>
                  <button className="icon-btn layer-eye" type="button" onClick={() => mutateLayer(layer.id, (item) => ({ ...item, visible: !item.visible }))} aria-label={`${layer.visible ? "Hide" : "Show"} ${layer.name}`} title={layer.visible ? "Hide layer" : "Show layer"}>{layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}</button>
                  <button className="icon-btn layer-delete" type="button" onClick={() => { commitDocument((document) => ({ ...document, adjustments: { ...document.adjustments, layers: document.adjustments.layers.filter((item) => item.id !== layer.id) } })); if (selectedLayerId === layer.id) setSelectedLayerId(null) }} aria-label={`Delete ${layer.name}`} title="Delete layer"><Trash2 size={13} /></button>
                  <div className="layer-order-buttons"><button className="icon-btn" type="button" aria-label={`Move ${layer.name} up`} onClick={() => reorderLayer(layer.id, 1)}><ArrowUp size={12} /></button><button className="icon-btn" type="button" aria-label={`Move ${layer.name} down`} onClick={() => reorderLayer(layer.id, -1)}><ArrowDown size={12} /></button></div>
                </div>
              ))}
              <button className="add-layer-button" type="button" onClick={addPaintLayer}><Layers size={14} /> Add paint layer</button>
            </div>
          </aside>

          <section className="canvas-area" aria-label="Image canvas">
            <div className="canvas-topline"><span>Canvas · {projectName}</span><span>{layers.length + 1} layers</span></div>
            <div className="canvas-checker">
              <EditorCanvas photo={photo} adjustments={adjustments} layers={layers} activeTool={activeTool} zoom={zoom} cropSelection={cropSelection} canvasRef={canvasRef} pan={pan} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} />
            </div>
            <div className="canvas-status"><span>{activeTool}{activeTool === "Crop" ? " · drag to select" : activeTool === "Text" ? " · click to place" : " tool"}</span><span>{zoom}% · {layers.length + 1} layers</span></div>
          </section>

          <aside className="panels right-panel">
            <div className="panel-group">
              <h2 className="panel-title">Image</h2>
              <div className="layer-row"><ImagePlus size={15} /><span className="layer-name">{projectName}</span></div>
              <button className="upload-area" type="button" onClick={() => replaceFileInput.current?.click()}><Upload size={17} /><span>Replace base image</span><small>PNG, JPEG or WebP · 5 MB max</small></button>
            </div>
            {selectedLayer && <div className="panel-group">
              <h2 className="panel-title">Selected layer</h2>
              <label className="editor-slider"><span className="slider-label"><span>Opacity</span><output>{Math.round(selectedLayer.opacity * 100)}%</output></span><input type="range" min="0" max="100" value={Math.round(selectedLayer.opacity * 100)} onPointerDown={checkpoint} onChange={(event) => updateDocument((document) => ({ ...document, adjustments: { ...document.adjustments, layers: document.adjustments.layers.map((layer) => layer.id === selectedLayer.id ? { ...layer, opacity: Number(event.target.value) / 100 } : layer) } }))} aria-label="Layer opacity" /></label>
              {selectedLayer.type === "text" && <label className="text-control">Layer text<input value={selectedLayer.text ?? ""} onFocus={checkpoint} onChange={(event) => updateDocument((document) => ({ ...document, adjustments: { ...document.adjustments, layers: document.adjustments.layers.map((layer) => layer.id === selectedLayer.id ? { ...layer, text: event.target.value.slice(0, 1000), name: event.target.value.slice(0, 50) || "Text" } : layer) } }))} /></label>}
              {selectedLayer.type === "image" && selectedLayer.attribution && <div className="attribution-card"><p>Source credit</p><span>{selectedLayer.attribution.author}</span><a href={selectedLayer.attribution.licenseUrl} target="_blank" rel="noreferrer">{selectedLayer.attribution.license}</a><a href={selectedLayer.attribution.pageUrl} target="_blank" rel="noreferrer">View Commons file</a></div>}
            </div>}
            <div className="panel-group">
              <h2 className="panel-title">Quick actions</h2>
              <button className="tool-button quick-action" type="button" onClick={() => commitDocument((document) => ({ ...document, adjustments: { ...document.adjustments, contrast: 112, saturation: 108 } }))}><Sparkles size={15} /> Auto enhance</button>
              <button className="tool-button quick-action" type="button" onClick={() => void removeBackground()} disabled={backgroundRemoving}>{backgroundRemoving ? <LoaderCircle size={15} className="spin" /> : <SlidersHorizontal size={15} />}{backgroundRemoving ? modelProgress === null ? "Loading model…" : `Removing background ${modelProgress}%` : "Remove background"}</button>
              <button className="tool-button quick-action" type="button" onClick={() => setSearchOpen(true)}><Search size={15} /> Search web images</button>
            </div>
            <div className="demo-disclaimer editor-disclaimer">Background removal runs in your browser. Saved changes are stored with this account&apos;s project.</div>
          </aside>
        </div>
      </section>
      {backgroundRemoving && <div className="processing-pill" role="status"><LoaderCircle size={15} className="spin" />{modelProgress === null ? "Loading background model…" : `Preparing image · ${modelProgress}%`}</div>}
      {toast && <div className="toast-note" role="status">{toast}</div>}
      <ImageSearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} onAddImage={addCommonsImage} />
    </main>
  )
}
