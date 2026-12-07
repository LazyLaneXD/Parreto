"use client"

import { useEffect, useRef, useState } from "react"
import { applyImageTool, IMAGE_TOOLS, type ImageToolId } from "@/lib/image-tools"

type Parameter = { readonly default: number | string; readonly min?: number; readonly max?: number; readonly integer?: boolean; readonly description: string }

export default function ImageToolsPanel({ photo, onApply }: { photo: string; onApply: (data: string, label: string) => void }) {
  const [selected, setSelected] = useState<ImageToolId>("rotate")
  const [values, setValues] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const currentPhoto = useRef(photo)
  useEffect(() => { currentPhoto.current = photo }, [photo])
  const tool = IMAGE_TOOLS.find((item) => item.id === selected)!
  const parameters = Object.entries(tool.parameters as Record<string, Parameter>)

  async function apply() {
    setBusy(true)
    setError("")
    try {
      const image = new Image()
      image.crossOrigin = "anonymous"
      const loaded = new Promise<void>((resolve, reject) => {
        image.onload = () => resolve()
        image.onerror = () => reject(new Error("Couldn’t load the image."))
      })
      image.src = photo
      await loaded
      const options = Object.fromEntries(parameters.map(([key, spec]) => {
        const value = values[key]
        if (value === undefined) return [key, spec.default]
        return [key, typeof spec.default === "number" ? (value === "" ? NaN : Number(value)) : value]
      }))
      const result = await applyImageTool(image, selected, options)
      if (currentPhoto.current !== photo) throw new Error("The image changed while this tool was running. Please apply it again.")
      onApply(result.toDataURL("image/png"), tool.label)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn’t apply this tool.")
    } finally { setBusy(false) }
  }

  return (
    <div className="panel-group">
      <h2 className="panel-title">Image tools</h2>
      <select aria-label="Image tool" value={selected} disabled={busy} onChange={(event) => {
        setSelected(event.target.value as ImageToolId)
        setValues({})
        setError("")
      }}>
        {IMAGE_TOOLS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
      <p className="image-tool-description">{tool.description}</p>
      {parameters.map(([key, spec]) => (
        <label key={key} className="image-tool-parameter">
          <span>{spec.description}</span>
          <input type={typeof spec.default === "string" ? "color" : "number"} min={spec.min} max={spec.max} step={spec.integer ? 1 : "any"}
            value={values[key] ?? spec.default} disabled={busy}
            onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))} />
        </label>
      ))}
      {error && <p className="image-tool-error" role="alert">{error}</p>}
      <button className="tool-button image-tool-apply" disabled={busy} onClick={() => void apply()}>{busy ? "Applying…" : `Apply ${tool.label}`}</button>
    </div>
  )
}
