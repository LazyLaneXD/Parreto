/**
 * Browser-only, non-destructive image operations.
 *
 * Example: await applyImageTool(image, "exposure", { stops: 0.75 })
 * IMAGE_TOOLS describes the parameters, defaults and ranges. Colors use
 * #RRGGBB. Invalid input, image loading failures, unavailable contexts, and
 * canvas security errors (including cross-origin taint) reject the promise.
 */

type Parameter = {
  readonly default: number | string
  readonly min?: number
  readonly max?: number
  readonly integer?: boolean
  readonly description: string
}
type Definition = {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly parameters: Readonly<Record<string, Parameter>>
}

export const IMAGE_TOOLS = [
  { id: "rotate", label: "Rotate 90°", description: "Rotate a quarter turn clockwise (1) or counterclockwise (-1).", parameters: { direction: { default: 1, min: -1, max: 1, integer: true, description: "Direction: -1 or 1" } } },
  { id: "flip-vertical", label: "Flip vertical", description: "Reflect top to bottom.", parameters: {} },
  { id: "resize", label: "Resize", description: "Supply one dimension to preserve aspect ratio, both for exact dimensions, or neither to halve the image.", parameters: { width: { default: 0, min: 0, max: 16384, integer: true, description: "Width in pixels; 0 derives it" }, height: { default: 0, min: 0, max: 16384, integer: true, description: "Height in pixels; 0 derives it" } } },
  { id: "grayscale", label: "Grayscale", description: "Convert to luminance-based monochrome.", parameters: {} },
  { id: "sepia", label: "Sepia", description: "Apply a classic sepia tone.", parameters: { amount: { default: 1, min: 0, max: 1, description: "Effect strength" } } },
  { id: "invert", label: "Invert", description: "Invert RGB without changing alpha.", parameters: {} },
  { id: "opacity", label: "Opacity", description: "Multiply existing alpha.", parameters: { amount: { default: 0.5, min: 0, max: 1, description: "Opacity multiplier" } } },
  { id: "vignette", label: "Vignette", description: "Darken progressively toward the corners.", parameters: { amount: { default: 0.5, min: 0, max: 1, description: "Maximum corner darkening" } } },
  { id: "exposure", label: "Exposure", description: "Multiply RGB by 2 raised to the exposure stops.", parameters: { stops: { default: 1, min: -5, max: 5, description: "Exposure adjustment in stops" } } },
  { id: "gamma", label: "Gamma", description: "Adjust midtones using a power curve; values above 1 brighten.", parameters: { gamma: { default: 1.5, min: 0.1, max: 5, description: "Gamma exponent denominator" } } },
  { id: "highlights", label: "Highlights", description: "Lighten or darken bright areas preferentially.", parameters: { amount: { default: -0.5, min: -1, max: 1, description: "Signed adjustment" } } },
  { id: "shadows", label: "Shadows", description: "Lighten or darken dark areas preferentially.", parameters: { amount: { default: 0.5, min: -1, max: 1, description: "Signed adjustment" } } },
  { id: "vibrance", label: "Vibrance", description: "Adjust saturation preferentially in less saturated pixels.", parameters: { amount: { default: 0.5, min: -1, max: 1, description: "Signed adjustment" } } },
  { id: "hue-rotate", label: "Hue rotate", description: "Rotate hues in HSL color space.", parameters: { degrees: { default: 90, min: -360, max: 360, description: "Hue rotation in degrees" } } },
  { id: "threshold", label: "Threshold", description: "Convert pixels to black or white by luminance.", parameters: { level: { default: 128, min: 0, max: 255, description: "Luminance cutoff" } } },
  { id: "posterize", label: "Posterize", description: "Reduce the number of levels per RGB channel.", parameters: { levels: { default: 4, min: 2, max: 256, integer: true, description: "Levels per channel" } } },
  { id: "solarize", label: "Solarize", description: "Invert channel values at or above the cutoff.", parameters: { threshold: { default: 128, min: 0, max: 255, description: "Per-channel cutoff" } } },
  { id: "duotone", label: "Duotone", description: "Map luminance between two colors.", parameters: { dark: { default: "#1a2140", description: "Shadow color (#RRGGBB)" }, light: { default: "#ffe2a8", description: "Highlight color (#RRGGBB)" } } },
  { id: "color-balance", label: "Color balance", description: "Add independent offsets to RGB channels.", parameters: { red: { default: 20, min: -255, max: 255, description: "Red offset" }, green: { default: 0, min: -255, max: 255, description: "Green offset" }, blue: { default: -20, min: -255, max: 255, description: "Blue offset" } } },
  { id: "pixelate", label: "Pixelate", description: "Replace blocks with their alpha-weighted average color and average alpha.", parameters: { size: { default: 8, min: 1, max: 256, integer: true, description: "Block size in pixels" } } },
  { id: "sharpen", label: "Sharpen", description: "Apply a 3×3 sharpening kernel while preserving alpha.", parameters: { amount: { default: 1, min: 0, max: 2, description: "Sharpening strength" } } },
  { id: "emboss", label: "Emboss", description: "Create a raised relief effect while preserving alpha.", parameters: {} },
  { id: "edge-detect", label: "Edge detect", description: "Find edges with a Laplacian kernel while preserving alpha.", parameters: {} },
  { id: "color-key", label: "Color key", description: "Remove pixels near a chosen RGB color, optionally feathering the edge.", parameters: { color: { default: "#00ff00", description: "Key color (#RRGGBB)" }, tolerance: { default: 40, min: 0, max: 442, description: "RGB distance fully removed" }, feather: { default: 20, min: 0, max: 442, description: "RGB distance over which opacity fades in" } } },
  { id: "auto-levels", label: "Auto levels", description: "Stretch each RGB channel to its visible minimum and maximum; constant channels are unchanged.", parameters: {} },
] as const satisfies readonly Definition[]

export type ImageToolId = (typeof IMAGE_TOOLS)[number]["id"]
type ToolDefinition<I extends ImageToolId> = Extract<(typeof IMAGE_TOOLS)[number], { id: I }>
type ValueOf<P> = P extends { readonly default: infer V } ? V extends number ? number : V extends string ? string : never : never
export type ImageToolOptions<I extends ImageToolId> = { [K in keyof ToolDefinition<I>["parameters"]]?: ValueOf<ToolDefinition<I>["parameters"][K]> }
export type ImageToolSource = HTMLCanvasElement | HTMLImageElement

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 16384 || height > 16384 || width * height > 64_000_000) {
    throw new RangeError("Canvas dimensions must be positive, at most 16384 per side and 64 million pixels")
  }
  const result = document.createElement("canvas")
  result.width = width
  result.height = height
  const context = result.getContext("2d")
  if (!context) throw new Error("Could not create a 2D canvas context")
  return [result, context]
}

async function sourceSize(source: ImageToolSource): Promise<[number, number]> {
  if (source instanceof HTMLCanvasElement) return [source.width, source.height]
  if (!(source instanceof HTMLImageElement)) throw new TypeError("Source must be an HTMLCanvasElement or HTMLImageElement")
  if (!source.complete) {
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => { source.removeEventListener("load", loaded); source.removeEventListener("error", failed) }
      const loaded = () => { cleanup(); resolve() }
      const failed = () => { cleanup(); reject(new Error("Image failed to load")) }
      source.addEventListener("load", loaded)
      source.addEventListener("error", failed)
    })
  }
  if (!source.naturalWidth || !source.naturalHeight) throw new Error("Image is empty or failed to load")
  return [source.naturalWidth, source.naturalHeight]
}

function rgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
}
function luminance(r: number, g: number, b: number): number { return 0.2126 * r + 0.7152 * g + 0.0722 * b }

/** Apply one tool to a canvas or image element, returning a fresh canvas. */
export async function applyImageTool<I extends ImageToolId>(source: ImageToolSource, id: I, options: ImageToolOptions<I> = {}): Promise<HTMLCanvasElement> {
  if (typeof document === "undefined") throw new Error("Image tools require a browser")
  const definition: Definition | undefined = IMAGE_TOOLS.find((tool) => tool.id === id)
  if (!definition) throw new RangeError(`Unknown image tool: ${id}`)
  if (!options || typeof options !== "object" || Array.isArray(options)) throw new TypeError("Options must be an object")
  const supplied = options as Record<string, unknown>
  for (const key of Object.keys(supplied)) if (!Object.hasOwn(definition.parameters, key)) throw new RangeError(`Unknown parameter: ${key}`)
  const values: Record<string, number | string> = {}
  for (const [key, spec] of Object.entries(definition.parameters)) {
    const value = supplied[key] === undefined ? spec.default : supplied[key]
    if (typeof spec.default === "number") {
      if (typeof value !== "number" || !Number.isFinite(value) || (spec.min !== undefined && value < spec.min) || (spec.max !== undefined && value > spec.max) || (spec.integer && !Number.isInteger(value))) throw new RangeError(`Invalid ${key}`)
    } else if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) throw new RangeError(`Invalid ${key}: expected #RRGGBB`)
    values[key] = value as number | string
  }
  const n = (key: string) => values[key] as number
  if (id === "rotate" && n("direction") === 0) throw new RangeError("Rotate direction must be -1 or 1")
  const [width, height] = await sourceSize(source)
  const [copy, ctx] = canvas(width, height)
  ctx.drawImage(source, 0, 0)
  // Detect cross-origin taint even for geometry-only operations.
  ctx.getImageData(0, 0, 1, 1)

  if (id === "rotate") {
    const [out, c] = canvas(height, width)
    if (n("direction") === 1) { c.translate(height, 0); c.rotate(Math.PI / 2) }
    else { c.translate(0, width); c.rotate(-Math.PI / 2) }
    c.drawImage(copy, 0, 0)
    return out
  }
  if (id === "flip-vertical") {
    const [out, c] = canvas(width, height)
    c.translate(0, height); c.scale(1, -1); c.drawImage(copy, 0, 0)
    return out
  }
  if (id === "resize") {
    let w = n("width"), h = n("height")
    if (!w && !h) { w = Math.max(1, Math.round(width / 2)); h = Math.max(1, Math.round(height / 2)) }
    else if (!w) w = Math.max(1, Math.round(width * h / height))
    else if (!h) h = Math.max(1, Math.round(height * w / width))
    const [out, c] = canvas(w, h)
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; c.drawImage(copy, 0, 0, w, h)
    return out
  }

  const image = ctx.getImageData(0, 0, width, height), data = image.data
  if (id === "pixelate") {
    const size = n("size")
    for (let y = 0; y < height; y += size) for (let x = 0; x < width; x += size) {
      const endX = Math.min(x + size, width), endY = Math.min(y + size, height)
      let a = 0, r = 0, g = 0, b = 0
      for (let yy = y; yy < endY; yy++) for (let xx = x; xx < endX; xx++) {
        const i = (yy * width + xx) * 4, alpha = data[i + 3]
        a += alpha; r += data[i] * alpha; g += data[i + 1] * alpha; b += data[i + 2] * alpha
      }
      const count = (endX - x) * (endY - y)
      for (let yy = y; yy < endY; yy++) for (let xx = x; xx < endX; xx++) {
        const i = (yy * width + xx) * 4
        data[i] = a ? r / a : 0; data[i + 1] = a ? g / a : 0; data[i + 2] = a ? b / a : 0; data[i + 3] = a / count
      }
    }
  } else if (id === "sharpen" || id === "emboss" || id === "edge-detect") {
    const amount = id === "sharpen" ? n("amount") : 1
    const kernel = id === "sharpen" ? [0, -amount, 0, -amount, 1 + 4 * amount, -amount, 0, -amount, 0] : id === "emboss" ? [-2, -1, 0, -1, 1, 1, 0, 1, 2] : [-1, -1, -1, -1, 8, -1, -1, -1, -1]
    const original = new Uint8ClampedArray(data)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      for (let channel = 0; channel < 3; channel++) {
        let sum = id === "emboss" ? 128 : 0
        for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) {
          const xx = Math.max(0, Math.min(width - 1, x + kx)), yy = Math.max(0, Math.min(height - 1, y + ky)), j = (yy * width + xx) * 4
          const alpha = original[j + 3] / 255
          sum += (original[j + channel] * alpha + original[i + channel] * (1 - alpha)) * kernel[(ky + 1) * 3 + kx + 1]
        }
        data[i + channel] = sum
      }
    }
  } else {
    const min = [255, 255, 255], max = [0, 0, 0]
    if (id === "auto-levels") for (let i = 0; i < data.length; i += 4) if (data[i + 3]) for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], data[i + c]); max[c] = Math.max(max[c], data[i + c]) }
    const dark = id === "duotone" ? rgb(values.dark as string) : [0, 0, 0]
    const light = id === "duotone" ? rgb(values.light as string) : [0, 0, 0]
    const key = id === "color-key" ? rgb(values.color as string) : [0, 0, 0]
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2], lum = luminance(r, g, b), channels = [r, g, b]
      switch (id) {
        case "grayscale": channels.fill(lum); break
        case "sepia": {
          const a = n("amount"), target = [0.393 * r + 0.769 * g + 0.189 * b, 0.349 * r + 0.686 * g + 0.168 * b, 0.272 * r + 0.534 * g + 0.131 * b]
          for (let c = 0; c < 3; c++) channels[c] += (Math.min(255, target[c]) - channels[c]) * a
          break
        }
        case "invert": for (let c = 0; c < 3; c++) channels[c] = 255 - channels[c]; break
        case "opacity": data[i + 3] *= n("amount"); break
        case "vignette": {
          const p = i / 4, x = p % width, y = Math.floor(p / width)
          const dx = width === 1 ? 0 : (2 * x / (width - 1) - 1), dy = height === 1 ? 0 : (2 * y / (height - 1) - 1)
          const factor = 1 - n("amount") * Math.min(1, (dx * dx + dy * dy) / 2)
          for (let c = 0; c < 3; c++) channels[c] *= factor
          break
        }
        case "exposure": for (let c = 0; c < 3; c++) channels[c] *= 2 ** n("stops"); break
        case "gamma": for (let c = 0; c < 3; c++) channels[c] = 255 * (channels[c] / 255) ** (1 / n("gamma")); break
        case "highlights": case "shadows": {
          const weight = id === "highlights" ? (lum / 255) ** 2 : (1 - lum / 255) ** 2, amount = n("amount") * weight
          for (let c = 0; c < 3; c++) channels[c] += amount >= 0 ? (255 - channels[c]) * amount : channels[c] * amount
          break
        }
        case "vibrance": {
          const hi = Math.max(r, g, b), lo = Math.min(r, g, b), saturation = hi === 0 ? 0 : (hi - lo) / hi
          const factor = 1 + n("amount") * (1 - saturation)
          for (let c = 0; c < 3; c++) channels[c] = lum + (channels[c] - lum) * factor
          break
        }
        case "hue-rotate": {
          const maxColor = Math.max(r, g, b) / 255, minColor = Math.min(r, g, b) / 255, delta = maxColor - minColor, l = (maxColor + minColor) / 2
          if (delta) {
            const s = delta / (1 - Math.abs(2 * l - 1))
            let h = maxColor === r / 255 ? ((g - b) / 255 / delta) % 6 : maxColor === g / 255 ? (b - r) / 255 / delta + 2 : (r - g) / 255 / delta + 4
            h = ((h * 60 + n("degrees")) % 360 + 360) % 360
            const chroma = (1 - Math.abs(2 * l - 1)) * s, x = chroma * (1 - Math.abs((h / 60) % 2 - 1)), m = l - chroma / 2
            const v = h < 60 ? [chroma, x, 0] : h < 120 ? [x, chroma, 0] : h < 180 ? [0, chroma, x] : h < 240 ? [0, x, chroma] : h < 300 ? [x, 0, chroma] : [chroma, 0, x]
            for (let c = 0; c < 3; c++) channels[c] = (v[c] + m) * 255
          }
          break
        }
        case "threshold": channels.fill(lum >= n("level") ? 255 : 0); break
        case "posterize": for (let c = 0; c < 3; c++) channels[c] = Math.round(channels[c] / 255 * (n("levels") - 1)) * 255 / (n("levels") - 1); break
        case "solarize": for (let c = 0; c < 3; c++) if (channels[c] >= n("threshold")) channels[c] = 255 - channels[c]; break
        case "duotone": for (let c = 0; c < 3; c++) channels[c] = dark[c] + (light[c] - dark[c]) * lum / 255; break
        case "color-balance": channels[0] += n("red"); channels[1] += n("green"); channels[2] += n("blue"); break
        case "color-key": {
          const distance = Math.hypot(r - key[0], g - key[1], b - key[2]), tolerance = n("tolerance"), feather = n("feather")
          const factor = distance <= tolerance ? 0 : feather === 0 ? 1 : Math.min(1, (distance - tolerance) / feather)
          data[i + 3] *= factor
          break
        }
        case "auto-levels": for (let c = 0; c < 3; c++) if (max[c] > min[c]) channels[c] = (channels[c] - min[c]) * 255 / (max[c] - min[c]); break
      }
      data[i] = channels[0]; data[i + 1] = channels[1]; data[i + 2] = channels[2]
    }
  }
  ctx.putImageData(image, 0, 0)
  return copy
}
