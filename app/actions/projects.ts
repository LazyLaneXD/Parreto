"use server"

import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { projects, type ProjectAdjustments } from "@/lib/db/schema"
import { and, desc, eq } from "drizzle-orm"
import { headers } from "next/headers"
import { revalidatePath } from "next/cache"

const defaultAdjustments: ProjectAdjustments = { brightness: 100, contrast: 100, saturation: 100, warmth: 0, blur: 0 }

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
  const ranges: Record<keyof ProjectAdjustments, [number, number, number]> = {
    brightness: [40, 160, 100], contrast: [40, 160, 100], saturation: [0, 180, 100], warmth: [-100, 100, 0], blur: [0, 12, 0],
  }
  return Object.fromEntries(Object.entries(ranges).map(([key, [min, max, fallback]]) => {
    const n = input[key]
    return [key, typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback]
  })) as ProjectAdjustments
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
  const [updated] = await db.update(projects).set({
    title,
    imageData: validateImageData(input.imageData),
    adjustments: validateAdjustments(input.adjustments),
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
