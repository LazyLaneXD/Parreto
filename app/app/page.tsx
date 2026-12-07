"use client"

import Image from "next/image"
import { useEffect, useMemo, useRef, useState } from "react"
import { FileImage, FolderOpen, Grid2X2, LayoutGrid, LogOut, MoreHorizontal, Plus, Search, Trash2, Upload } from "lucide-react"

type Project = { id: string; title: string; updated: string; label: string }
const initialProjects: Project[] = [
  { id: "lake-study", title: "Stillwater study", updated: "Edited just now", label: "Photo study" },
  { id: "field-notes", title: "Field notes · 04", updated: "Edited yesterday", label: "Color grade" },
  { id: "weekend-light", title: "Weekend light", updated: "Edited Oct 18", label: "New project" },
]

export default function ProjectLibrary() {
  const [mobile, setMobile] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [email, setEmail] = useState("")
  const [projects, setProjects] = useState(initialProjects)
  const [query, setQuery] = useState("")
  const [menuId, setMenuId] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) {
      setMobile(true)
      window.location.replace("https://adeptly180.vercel.app")
    }
  }, [])

  const filtered = useMemo(() => projects.filter((project) => project.title.toLowerCase().includes(query.toLowerCase())), [projects, query])
  function createProject() {
    const id = `canvas-${Date.now()}`
    setProjects((current) => [{ id, title: "Untitled project", updated: "Edited just now", label: "New project" }, ...current])
    window.location.assign(`/app/editor/${id}`)
  }
  function openProject(id: string) { window.location.assign(`/app/editor/${id}`) }
  function importImage(file?: File) {
    if (!file || !file.type.startsWith("image/")) return
    const id = `image-${Date.now()}`
    const title = file.name.replace(/\.[^.]+$/, "") || "Imported image"
    setProjects((current) => [{ id, title, updated: "Imported just now", label: "Imported image" }, ...current])
    window.location.assign(`/app/editor/${id}?name=${encodeURIComponent(title)}&image=${encodeURIComponent(URL.createObjectURL(file))}`)
  }

  if (mobile) return <main className="mobile-redirect"><section><Image src="/parreto-mascot.png" alt="Parreto mascot" width={130} height={130} /><h1>Parreto is made for a bigger canvas.</h1><p>Opening Adept Office for you. For the full editing experience, come back on a desktop.</p></section></main>

  if (!signedIn) return (
    <main className="app-shell">
      <header className="app-topbar"><div className="app-brand"><span className="brand-mark">P</span>Parreto</div><span className="top-meta">Created by Adept Office</span></header>
      <section className="library" style={{ maxWidth: 580, paddingTop: 90 }}>
        <div className="eyebrow">Welcome to your studio</div><h1 style={{ marginTop: 14 }}>Your ideas, in one place.</h1>
        <p className="library-sub" style={{ marginBottom: 24 }}>Sign in to get started with Parreto.</p>
        <form onSubmit={(event) => { event.preventDefault(); if (email.includes("@")) setSignedIn(true) }} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label htmlFor="email" style={{ fontWeight: 700, fontSize: 12 }}>Email address</label>
          <input id="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 13, background: "white" }} />
          <button className="create-btn" type="submit" style={{ justifyContent: "center" }}>Continue to demo <span aria-hidden="true">→</span></button>
        </form>
        <p className="demo-disclaimer">Demo account only: no password, authentication, or account is created. This prototype does not save your projects between visits.</p>
      </section>
    </main>
  )

  return (
    <main className="app-shell">
      <header className="app-topbar">
        <div className="app-top-left"><a href="/" className="app-brand" style={{ color: "inherit", textDecoration: "none" }}><span className="brand-mark">P</span>Parreto</a><span style={{ color: "var(--border)" }}>|</span><span className="top-meta">Your studio</span></div>
        <div className="app-top-right"><span className="top-meta">Demo workspace</span><div className="avatar" title={email}>{email.slice(0, 1).toUpperCase() || "A"}</div><button className="icon-btn" aria-label="Exit demo" onClick={() => setSignedIn(false)}><LogOut size={16} /></button></div>
      </header>
      <div className="app-body">
        <aside className="sidebar">
          <div className="sidebar-label">Workspace</div>
          <button className="sidebar-item active"><Grid2X2 size={16} /> All projects</button>
          <button className="sidebar-item" onClick={() => fileRef.current?.click()}><Upload size={16} /> Import image</button>
          <input ref={fileRef} className="hidden-input" type="file" accept="image/*" onChange={(event) => importImage(event.target.files?.[0])} />
          <div className="sidebar-label" style={{ marginTop: 28 }}>Your space</div>
          <button className="sidebar-item"><FolderOpen size={16} /> Recent</button>
          <div className="sidebar-note">Your work stays in this browser session. Connect storage later to keep it across visits.</div>
        </aside>
        <section className="library">
          <div className="library-head"><div><div className="eyebrow" style={{ marginBottom: 10 }}>Your workspace</div><h1>Good to see you.</h1><p className="library-sub">A home for every idea you&apos;re working on.</p></div><button className="create-btn" onClick={createProject}><Plus size={17} /> Create project</button></div>
          <div className="project-toolbar"><h2>Recent projects <span style={{ color: "var(--muted-foreground)", fontWeight: 400 }}>({filtered.length})</span></h2><label className="search-box"><Search size={14} /><input aria-label="Search projects" placeholder="Find a project" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
          <div className="project-grid">
            {filtered.map((project, index) => (
              <article className="project-card" key={project.id} onClick={() => openProject(project.id)} onKeyDown={(event) => { if (event.key === "Enter") openProject(project.id) }} role="button" tabIndex={0} aria-label={`Open ${project.title}`}>
                <div className="project-thumb"><Image src="/sample-photo.png" alt="Mountain lake photo project preview" width={800} height={520} priority={index === 0} /><span className="thumb-tag">{project.label}</span></div>
                <div className="project-details"><div className="project-title-row"><h3>{project.title}</h3><button className="icon-btn" aria-label={`Project actions for ${project.title}`} onClick={(event) => { event.stopPropagation(); setMenuId(menuId === project.id ? null : project.id) }}><MoreHorizontal size={17} /></button></div><p>{project.updated}</p>
                  {menuId === project.id && <button className="icon-btn" style={{ color: "#a43f32", display: "flex", gap: 6, marginTop: 4 }} onClick={(event) => { event.stopPropagation(); setProjects((current) => current.filter((item) => item.id !== project.id)); setMenuId(null) }}><Trash2 size={14} /> Delete project</button>}
                </div>
              </article>
            ))}
            {filtered.length === 0 && <div className="empty-projects"><FileImage size={26} /><h3>{query ? "No projects found" : "Your canvas is clear"}</h3><p>{query ? "Try another search." : "Start with a blank canvas or bring in an image."}</p>{!query && <button className="create-btn" style={{ margin: "16px auto 0" }} onClick={createProject}><Plus size={16} /> Create project</button>}</div>}
          </div>
          <div className="demo-disclaimer">This is a front-end demo. Projects are held in temporary page state and will reset when you refresh. Your email isn&apos;t sent or stored.</div>
        </section>
      </div>
    </main>
  )
}
