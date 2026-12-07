"use client"

import { useEffect, useRef } from "react"
import type { PointerEvent as ReactPointerEvent, RefObject } from "react"
import type { EditorLayer, ProjectAdjustments } from "@/lib/db/schema"

export type CanvasPoint = { x: number; y: number }
export type CropSelection = { x: number; y: number; width: number; height: number }

type Props = {
  photo: string
  adjustments: ProjectAdjustments
  layers: EditorLayer[]
  activeTool: string
  zoom: number
  cropSelection: CropSelection | null
  canvasRef: RefObject<HTMLCanvasElement | null>
  pan: CanvasPoint
  onPointerDown: (point: CanvasPoint) => void
  onPointerMove: (point: CanvasPoint) => void
  onPointerUp: () => void
}

export default function EditorCanvas({ photo, adjustments, layers, activeTool, zoom, cropSelection, canvasRef, pan, onPointerDown, onPointerMove, onPointerUp }: Props) {
  const imageCache = useRef(new Map<string, HTMLImageElement>())

  useEffect(() => {
    let cancelled = false
    const base = new Image()
    base.crossOrigin = "anonymous"
    base.onload = async () => {
      if (cancelled) return
      const overlayImages = await Promise.all(layers.filter((layer) => layer.visible && layer.type === "image" && layer.imageData).map(async (layer) => {
        const src = layer.imageData!
        let cached = imageCache.current.get(src)
        if (!cached) {
          cached = new Image()
          cached.src = src
          imageCache.current.set(src, cached)
        }
        if (!cached.complete) await new Promise<void>((resolve) => {
          cached!.onload = () => resolve()
          cached!.onerror = () => resolve()
        })
        return [layer.id, cached] as const
      }))
      if (cancelled) return
      const canvas = canvasRef.current
      const context = canvas?.getContext("2d")
      if (!canvas || !context) return
      canvas.width = base.naturalWidth
      canvas.height = base.naturalHeight
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.save()
      context.filter = `brightness(${adjustments.brightness}%) contrast(${adjustments.contrast}%) saturate(${adjustments.saturation}%) sepia(${Math.max(0, adjustments.warmth)}%) hue-rotate(${Math.min(0, adjustments.warmth) * -0.5}deg) blur(${adjustments.blur}px)`
      if (adjustments.flipped) {
        context.translate(canvas.width, 0)
        context.scale(-1, 1)
      }
      context.drawImage(base, 0, 0, canvas.width, canvas.height)
      context.restore()

      const imageById = new Map(overlayImages)
      for (const layer of layers) {
        if (!layer.visible) continue
        context.save()
        context.globalAlpha = layer.opacity
        if (layer.type === "paint") {
          for (const stroke of layer.strokes ?? []) {
            if (!stroke.points.length) continue
            context.beginPath()
            context.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over"
            context.lineWidth = stroke.size
            context.lineCap = "round"
            context.lineJoin = "round"
            context.strokeStyle = stroke.color
            context.fillStyle = stroke.color
            const first = stroke.points[0]
            if (stroke.points.length === 1) {
              context.arc(first.x * canvas.width, first.y * canvas.height, stroke.size / 2, 0, Math.PI * 2)
              context.fill()
            } else {
              context.moveTo(first.x * canvas.width, first.y * canvas.height)
              for (const point of stroke.points.slice(1)) context.lineTo(point.x * canvas.width, point.y * canvas.height)
              context.stroke()
            }
          }
        } else if (layer.type === "text") {
          context.globalCompositeOperation = "source-over"
          context.font = `600 ${layer.fontSize ?? 64}px Arial, sans-serif`
          context.textBaseline = "top"
          context.fillStyle = layer.color ?? "#ffffff"
          context.fillText(layer.text ?? "", (layer.x ?? 0.1) * canvas.width, (layer.y ?? 0.1) * canvas.height, canvas.width * 0.8)
        } else {
          const image = imageById.get(layer.id)
          if (image?.complete && image.naturalWidth) {
            context.globalCompositeOperation = "source-over"
            context.drawImage(image, (layer.x ?? 0.2) * canvas.width, (layer.y ?? 0.2) * canvas.height, (layer.width ?? 0.4) * canvas.width, (layer.height ?? 0.4) * canvas.height)
          }
        }
        context.restore()
      }
    }
    base.onerror = () => { if (!cancelled) canvasRef.current?.setAttribute("data-image-error", "true") }
    base.src = photo
    return () => { cancelled = true }
  }, [photo, adjustments, layers])

  function getPoint(event: ReactPointerEvent<HTMLCanvasElement>): CanvasPoint {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)), y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)) }
  }

  return (
    <div className="canvas-frame" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom / 100})` }}>
      <canvas
        ref={canvasRef}
        className={`editor-canvas ${activeTool === "Hand" ? "tool-hand" : activeTool === "Move" ? "tool-move" : "tool-draw"}`}
        aria-label="Editable image canvas"
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); onPointerDown(getPoint(event)) }}
        onPointerMove={(event) => onPointerMove(getPoint(event))}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      {activeTool === "Crop" && cropSelection && cropSelection.width > 0 && cropSelection.height > 0 && (
        <div className="crop-outline" style={{ left: `${cropSelection.x * 100}%`, top: `${cropSelection.y * 100}%`, width: `${cropSelection.width * 100}%`, height: `${cropSelection.height * 100}%` }} />
      )}
    </div>
  )
}
