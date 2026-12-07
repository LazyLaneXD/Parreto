"use server"

import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { projects, type ProjectAdjustments } from "@/lib/db/schema"
import { and, desc, eq } from "drizzle-orm"
import { headers } from "next/headers"
import { revalidatePath } from "next/cache"

const defaultAdjustments: ProjectAdjustments = { brightness: 100, contrast: 100, saturation: 100, warmth: 0, blur: 0, flipped: false, layers: [] }
type AdjustmentKey = "brightness" | "contrast" | "saturation" | "warmth" | "blur"
const imageDataPattern = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/
const colorPattern = /^#[0-9a-fA-F]{6}$/

function clamp(value: number, min: number, max: number) { return Math.min(max, Math.max(min, value)) }
function safeUrl(value: unknown, host?: string): string {
  if (typeof value !== "string" || value.length > 2000) return ""
  try {
    const parsed = new URL(value)
    return parsed.protocol === "https:" && (!host || parsed.hostname === host) ? parsed.href : ""
  } catch { return "" }
}

function validateLayers(value: unknown): ProjectAdjustments["layers"] {
  if (value == null) return []
  if (!Array.isArray(value) || value.length > 24 || JSON.stringify(value).length > 5_500_000) throw new Error("This project has too many saved layers.")
  let pointCount = 0
  return value.map((value, index) => {
    if (!value || typeof value !== "object") throw new Error("A saved layer is invalid.")
    const input = value as Record<string, unknown>
    const id = typeof input.id === "string" ? input.id.slice(0, 100) : `layer-${index}`
    const name = typeof input.name === "string" ? input.name.trim().slice(0, 100) : `Layer ${index + 1}`
    const opacity = typeof input.opacity === "number" && Number.isFinite(input.opacity) ? clamp(input.opacity, 0, 1) : 1
    const common = { id, name: name || `Layer ${index + 1}`, visible: input.visible !== false, opacity }

    if (input.type === "text") {
      const text = typeof input.text === "string" ? input.text.slice(0, 1000) : ""
      const color = typeof input.color === "string" && colorPattern.test(input.color) ? input.color : "#ffffff"
      const fontSize = typeof input.fontSize === "number" && Number.isFinite(input.fontSize) ? clamp(input.fontSize, 8, 800) : 64
      return { ...common, type: "text" as const, text, color, fontSize, x: numeric(input.x, 0, 1), y: numeric(input.y, 0, 1) }
    }

    if (input.type === "image") {
      if (typeof input.imageData !== "string" || input.imageData.length > 2_500_000 || !imageDataPattern.test(input.imageData)) throw new Error("An added image is invalid or too large.")
      const attributionInput = input.attribution && typeof input.attribution === "object" ? input.attribution as Record<string, unknown> : undefined
      const attribution = attributionInput ? {
        author: typeof attributionInput.author === "string" ? attributionInput.author.slice(0, 240) : "",
        license: typeof attributionInput.license === "string" ? attributionInput.license.slice(0, 120) : "",
        licenseUrl: safeUrl(attributionInput.licenseUrl),
        pageUrl: safeUrl(attributionInput.pageUrl, "commons.wikimedia.org"),
      } : undefined
      return { ...common, type: "image" as const, imageData: input.imageData, x: numeric(input.x, -1, 1), y: numeric(input.y, -1, 1), width: numeric(input.width, 0.01, 2, 0.4), height: numeric(input.height, 0.01, 2, 0.4), attribution }
    }

    if (input.type === "paint") {
      const rawStrokes = Array.isArray(input.strokes) ? input.strokes : []
      if (rawStrokes.length > 600) throw new Error("This paint layer has too many strokes.")
      const strokes = rawStrokes.map((strokeValue) => {
        if (!strokeValue || typeof strokeValue !== "object") return null
        const stroke = strokeValue as Record<string, unknown>
        const rawPoints = Array.isArray(stroke.points) ? stroke.points : []
        if (rawPoints.length > 2500) throw new Error("A paint stroke is too detailed to save.")
        pointCount += rawPoints.length
        if (pointCount > 30000) throw new Error("This project has too many paint points.")
        const points = rawPoints.map((pointValue) => {
          if (!pointValue || typeof pointValue !== "object") return null
          const point = pointValue as Record<string, unknown>
          if (typeof point.x !== "number" || !Number.isFinite(point.x) || typeof point.y !== "number" || !Number.isFinite(point.y)) return null
          return { x: clamp(point.x, 0, 1), y: clamp(point.y, 0, 1) }
        }).filter((point): point is { x: number; y: number } => point !== null)
        const size = typeof stroke.size === "number" && Number.isFinite(stroke.size) ? clamp(stroke.size, 1, 320) : 18
        const color = typeof stroke.color === "string" && colorPattern.test(stroke.color) ? stroke.color : "#ffffff"
        return { points, size, color, erase: stroke.erase === true }
      }).filter((stroke): stroke is NonNullable<typeof stroke> => stroke !== null)
      return { ...common, type: "paint" as const, strokes }
    }

    throw new Error("A saved layer has an unsupported type.")
  })
}

function numeric(value: unknown, min: number, max: number, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? clamp(value, min, max) : fallback
}

async function requireUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error("Please sign in to continue.")
  return session.user.id
}

function validateImageData(imageData: unknown): string | null {
  if (imageData == null) return null
  if (typeof imageData !== "string" || imageData.length > 7_000_000) throw new Error("Images must be smaller than 5 MB.")
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(imageData)) throw new Error("Use a PNG, JPEG, or WebP image.")
  return imageData
}

function validateAdjustments(value: unknown): ProjectAdjustments {
  if (!value || typeof value !== "object") return defaultAdjustments
  const input = value as Record<string, unknown>
  const ranges: Record<AdjustmentKey, [number, number, number]> = {
    brightness: [40, 160, 100], contrast: [40, 160, 100], saturation: [0, 180, 100], warmth: [-100, 100, 0], blur: [0, 12, 0],
  }
  const levels = Object.fromEntries(Object.entries(ranges).map(([key, [min, max, fallback]]) => {
    const n = input[key]
    return [key, typeof n === "number" && Number.isFinite(n) ? clamp(n, min, max) : fallback]
  })) as Pick<ProjectAdjustments, AdjustmentKey>
  return { ...levels, flipped: input.flipped === true, layers: validateLayers(input.layers) }
}

export async function listProjects() {
  const userId = await requireUserId()
  return db.select({ id: projects.id, title: projects.title, imageData: projects.imageData, updatedAt: projects.updatedAt })
    .from(projects).where(eq(projects.userId, userId)).orderBy(desc(projects.updatedAt))
}

export async function getProject(id: string) {
  const userId = await requireUserId()
  if (typeof id !== "string" || id.length > 100) throw new Error("Project not found.")
  const [project] = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.userId, userId))).limit(1)
  if (!project) throw new Error("Project not found.")
  return { ...project, adjustments: validateAdjustments(project.adjustments) }
}

export async function createProject(title = "Untitled project", imageData?: string | null) {
  const userId = await requireUserId()
  const safeTitle = typeof title === "string" ? title.trim().slice(0, 120) : ""
  const id = crypto.randomUUID()
  await db.insert(projects).values({ id, userId, title: safeTitle || "Untitled project", imageData: validateImageData(imageData), adjustments: defaultAdjustments })
  revalidatePath("/app")
  return id
}

export async function saveProject(input: { id: string; title: string; imageData?: string | null; adjustments: unknown }) {
  const userId = await requireUserId()
  if (!input || typeof input.id !== "string" || input.id.length > 100) throw new Error("Project not found.")
  const title = typeof input.title === "string" ? input.title.trim().slice(0, 120) : ""
  if (!title) throw new Error("Project name is required.")
  const imageData = validateImageData(input.imageData)
  const adjustments = validateAdjustments(input.adjustments)
  if ((imageData?.length ?? 0) + JSON.stringify(adjustments).length > 7_500_000) throw new Error("This project is too large to save. Reduce the number of image layers and try again.")
  const [updated] = await db.update(projects).set({
    title,
    imageData,
    adjustments,
    updatedAt: new Date(),
  }).where(and(eq(projects.id, input.id), eq(projects.userId, userId))).returning({ id: projects.id })
  if (!updated) throw new Error("Project not found.")
  revalidatePath("/app")
}

export async function deleteProject(id: string) {
  const userId = await requireUserId()
  if (typeof id !== "string" || id.length > 100) throw new Error("Project not found.")
  await db.delete(projects).where(and(eq(projects.id, id), eq(projects.userId, userId)))
  revalidatePath("/app")
}
