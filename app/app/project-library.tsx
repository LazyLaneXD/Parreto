"use client"

import Image from "next/image"
import { useRouter } from "next/navigation"
import { useMemo, useRef, useState } from "react"
import useSWR from "swr"
import { FileImage, FolderOpen, Grid2X2, LogOut, MoreHorizontal, Plus, Search, Trash2, Upload } from "lucide-react"
import { createProject, deleteProject, listProjects } from "@/app/actions/projects"
import { authClient } from "@/lib/auth-client"

type ProjectSummary = Awaited<ReturnType<typeof listProjects>>[number]

export default function ProjectLibrary({ email, name }: { email: string; name: string }) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const { data: projects = [], error, isLoading, mutate } = useSWR<ProjectSummary[]>("parreto-projects", listProjects)
  const [query, setQuery] = useState("")
  const [menuId, setMenuId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")

  const filtered = useMemo(() => projects.filter((project) => project.title.toLowerCase().includes(query.toLowerCase())), [projects, query])

  async function create(title = "Untitled project", imageData: string | null = null) {
    setBusy(true)
    try {
      const id = await createProject(title, imageData)
      await mutate()
      router.push(`/app/editor/${id}`)
    } catch {
      setMessage("Couldn’t create that project. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  async function importImage(file?: File) {
    if (!file) return
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
      setMessage("Choose a PNG, JPEG, or WebP image under 5 MB.")
      return
    }
    const reader = new FileReader()
    reader.onload = () => void create(file.name.replace(/\.[^.]+$/, "") || "Imported image", String(reader.result))
    reader.onerror = () => setMessage("We couldn’t read that image. Please try again.")
    reader.readAsDataURL(file)
  }

  async function removeProject(id: string) {
    try {
      await deleteProject(id)
      await mutate()
      setMenuId(null)
    } catch {
      setMessage("Couldn’t delete that project. Please try again.")
    }
  }

  return (
    <main className="app-shell">
      <header className="app-topbar">
        <div className="app-top-left"><a href="/" className="app-brand" style={{ color: "inherit", textDecoration: "none" }}><span className="brand-mark">P</span>Parreto</a><span style={{ color: "var(--border)" }}>|</span><span className="top-meta">Your studio</span></div>
        <div className="app-top-right"><span className="top-meta">{name || email}</span><div className="avatar" title={email}>{(name || email).slice(0, 1).toUpperCase()}</div><button className="icon-btn" aria-label="Sign out" onClick={async () => { await authClient.signOut(); router.replace("/sign-in"); router.refresh() }}><LogOut size={16} /></button></div>
      </header>
      <div className="app-body">
        <aside className="sidebar">
          <div className="sidebar-label">Workspace</div><button className="sidebar-item active"><Grid2X2 size={16} /> All projects</button>
          <button className="sidebar-item" onClick={() => fileRef.current?.click()}><Upload size={16} /> Import image</button>
          <input ref={fileRef} className="hidden-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { void importImage(event.target.files?.[0]); event.currentTarget.value = "" }} />
          <div className="sidebar-label" style={{ marginTop: 28 }}>Your space</div><button className="sidebar-item"><FolderOpen size={16} /> Recent</button>
          <div className="sidebar-note">Your projects are saved to your account and ready when you return.</div>
        </aside>
        <section className="library">
          <div className="library-head"><div><div className="eyebrow" style={{ marginBottom: 10 }}>Your workspace</div><h1>Good to see you{name ? `, ${name.split(" ")[0]}` : ""}.</h1><p className="library-sub">A home for every idea you&apos;re working on.</p></div><button className="create-btn" onClick={() => void create()} disabled={busy}><Plus size={17} /> Create project</button></div>
          <div className="project-toolbar"><h2>Recent projects <span style={{ color: "var(--muted-foreground)", fontWeight: 400 }}>({filtered.length})</span></h2><label className="search-box"><Search size={14} /><input aria-label="Search projects" placeholder="Find a project" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
          {error && <p className="auth-error" role="alert">Projects could not be loaded. Please refresh and try again.</p>}
          {message && <p className="auth-error" role="status">{message}</p>}
          <div className="project-grid">
            {filtered.map((project) => (
              <article className="project-card" key={project.id} onClick={() => router.push(`/app/editor/${project.id}`)} onKeyDown={(event) => { if (event.key === "Enter") router.push(`/app/editor/${project.id}`) }} role="button" tabIndex={0} aria-label={`Open ${project.title}`}>
                <div className="project-thumb">{project.imageData ? <img src={project.imageData} alt={`Preview of ${project.title}`} /> : <Image src="/sample-photo.png" alt="Mountain lake photo project preview" width={800} height={520} />}<span className="thumb-tag">Photo project</span></div>
                <div className="project-details"><div className="project-title-row"><h3>{project.title}</h3><button className="icon-btn" aria-label={`Project actions for ${project.title}`} onClick={(event) => { event.stopPropagation(); setMenuId(menuId === project.id ? null : project.id) }}><MoreHorizontal size={17} /></button></div><p>Edited {new Date(project.updatedAt).toLocaleDateString()}</p>
                  {menuId === project.id && <button className="icon-btn project-delete" onClick={(event) => { event.stopPropagation(); void removeProject(project.id) }}><Trash2 size={14} /> Delete project</button>}
                </div>
              </article>
            ))}
            {!isLoading && !error && filtered.length === 0 && <div className="empty-projects"><FileImage size={26} /><h3>{query ? "No projects found" : "Your canvas is clear"}</h3><p>{query ? "Try another search." : "Start with a blank canvas or bring in an image."}</p>{!query && <button className="create-btn" style={{ margin: "16px auto 0" }} onClick={() => void create()} disabled={busy}><Plus size={16} /> Create project</button>}</div>}
            {isLoading && <p className="library-sub">Loading your projects…</p>}
          </div>
        </section>
      </div>
    </main>
  )
}
