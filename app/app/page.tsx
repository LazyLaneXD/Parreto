import { headers } from "next/headers"
import { redirect } from "next/navigation"
import ProjectLibrary from "@/app/app/project-library"
import { auth } from "@/lib/auth"

export default async function ProjectLibraryPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect("/sign-in")
  return <ProjectLibrary email={session.user.email} name={session.user.name} />
}
