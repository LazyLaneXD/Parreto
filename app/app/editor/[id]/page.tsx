import { headers } from "next/headers"
import { redirect } from "next/navigation"
import PhotoEditor from "@/app/app/editor/photo-editor"
import { auth } from "@/lib/auth"

export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect("/sign-in")
  const { id } = await params
  return <PhotoEditor id={id} />
}
