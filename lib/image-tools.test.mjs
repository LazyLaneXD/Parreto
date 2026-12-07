import assert from "node:assert/strict"
import { test } from "node:test"
import { applyImageTool, IMAGE_TOOLS } from "./image-tools.ts"

class Canvas {
  width = 0
  height = 0
  pixels = new Uint8ClampedArray()
  context = {
    drawImage: (source) => {
      this.pixels = new Uint8ClampedArray(this.width * this.height * 4)
      this.pixels.set(source.pixels.subarray(0, this.pixels.length))
    },
    getImageData: (_x, _y, width, height) => ({ data: new Uint8ClampedArray(this.pixels.slice(0, width * height * 4)) }),
    putImageData: (image) => { this.pixels = new Uint8ClampedArray(image.data) },
    translate: () => {},
    rotate: () => {},
    scale: () => {},
  }
  getContext() { return this.context }
}
globalThis.HTMLCanvasElement = Canvas
globalThis.HTMLImageElement = class {}
globalThis.document = { createElement: () => new Canvas() }

function source() {
  const image = new Canvas()
  image.width = 2
  image.height = 1
  image.pixels = new Uint8ClampedArray([100, 150, 200, 128, 0, 255, 0, 255])
  return image
}

test("all 25 tools apply with their defaults without modifying the source", async () => {
  assert.equal(IMAGE_TOOLS.length, 25)
  for (const tool of IMAGE_TOOLS) {
    const image = source()
    const before = Array.from(image.pixels)
    const result = await applyImageTool(image, tool.id)
    assert.notEqual(result, image, tool.id)
    assert.deepEqual(Array.from(image.pixels), before, tool.id)
    assert.ok(result.width > 0 && result.height > 0, tool.id)
  }
})

test("pixel operations preserve or update alpha as expected", async () => {
  const image = source()
  assert.deepEqual(Array.from((await applyImageTool(image, "invert")).pixels.slice(0, 4)), [155, 105, 55, 128])
  assert.equal((await applyImageTool(image, "opacity", { amount: 0.5 })).pixels[3], 64)
  assert.equal((await applyImageTool(image, "color-key", { color: "#00ff00", tolerance: 0, feather: 0 })).pixels[7], 0)
})

test("geometry and parameter validation", async () => {
  const image = source()
  const rotated = await applyImageTool(image, "rotate", { direction: -1 })
  assert.deepEqual([rotated.width, rotated.height], [1, 2])
  const resized = await applyImageTool(image, "resize", { width: 10 })
  assert.deepEqual([resized.width, resized.height], [10, 5])
  await assert.rejects(applyImageTool(image, "rotate", { direction: 0 }), /direction/)
  await assert.rejects(applyImageTool(image, "opacity", { amount: 2 }), /amount/)
  await assert.rejects(applyImageTool(image, "color-key", { color: "green" }), /color/)
})
