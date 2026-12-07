type SegmentationMask = {
  data: ArrayLike<number>
  width: number
  height: number
  channels?: number
}

type SegmentationResult = { mask?: SegmentationMask }
type Segmenter = (image: string) => Promise<SegmentationResult[]>

type ProgressEvent = { status?: string; progress?: number }

let segmenterPromise: Promise<Segmenter> | undefined
let progressListener: ((progress: number) => void) | undefined

function getSegmenter(onProgress?: (progress: number) => void) {
  progressListener = onProgress
  if (!segmenterPromise) {
    segmenterPromise = import("@huggingface/transformers").then(async ({ pipeline }) => {
      const hasWebGPU = typeof navigator !== "undefined" && "gpu" in navigator
      const segmenter = await pipeline("image-segmentation", "Xenova/isnet-general-use", {
        device: hasWebGPU ? "webgpu" : "wasm",
        progress_callback: (event: ProgressEvent) => {
          if (typeof event?.progress === "number") progressListener?.(Math.round(event.progress))
        },
      })
      return segmenter as unknown as Segmenter
    }).catch((error) => {
      segmenterPromise = undefined
      throw error
    })
  }
  return segmenterPromise
}

function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("Couldn’t open this image for background removal."))
    image.src = source
  })
}

export async function removeImageBackground(source: string, onProgress?: (progress: number) => void) {
  const image = await loadImage(source)
  const segmenter = await getSegmenter(onProgress)
  const results = await segmenter(source)
  const mask = results.find((result) => result.mask?.data?.length)?.mask
  if (!mask || !mask.width || !mask.height) throw new Error("The model couldn’t create a usable subject mask.")

  const output = document.createElement("canvas")
  output.width = image.naturalWidth
  output.height = image.naturalHeight
  const context = output.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Error("Your browser couldn’t prepare the transparent image.")
  context.drawImage(image, 0, 0, output.width, output.height)
  const pixels = context.getImageData(0, 0, output.width, output.height)
  const pixelCount = mask.width * mask.height
  const channels = Math.max(1, Math.floor(mask.data.length / pixelCount))
  let maxValue = 0
  for (let index = 0; index < mask.data.length; index += channels) maxValue = Math.max(maxValue, Number(mask.data[index]) || 0)
  const normalizedMask = maxValue <= 1.01
  const scaleX = mask.width / output.width
  const scaleY = mask.height / output.height

  for (let y = 0; y < output.height; y++) {
    const maskY = Math.min(mask.height - 1, Math.floor(y * scaleY))
    for (let x = 0; x < output.width; x++) {
      const maskX = Math.min(mask.width - 1, Math.floor(x * scaleX))
      const raw = Number(mask.data[(maskY * mask.width + maskX) * channels]) || 0
      const alpha = normalizedMask ? raw * 255 : raw
      const offset = (y * output.width + x) * 4 + 3
      pixels.data[offset] = alpha < 10 ? 0 : alpha > 245 ? 255 : Math.round(alpha)
    }
  }

  context.putImageData(pixels, 0, 0)
  onProgress?.(100)
  return output.toDataURL("image/webp", 0.94)
}
