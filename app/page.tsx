"use client"

import Image from "next/image"
import { useEffect, useState } from "react"
import { ArrowRight, Check, Layers3, Sparkles, WandSparkles } from "lucide-react"

export default function HomePage() {
  const [confirmOpen, setConfirmOpen] = useState(false)

  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) {
      window.location.replace("https://adeptly180.vercel.app")
    }
  }, [])

  function launchParreto() {
    const opened = window.open("/app", "parreto-editor", "popup=yes,width=1440,height=960,resizable=yes,scrollbars=yes")
    if (opened) opened.opener = null
    else window.location.assign("/app")
    setConfirmOpen(false)
  }

  return (
    <main className="landing">
      <header className="topbar">
        <div className="brand"><span className="brand-mark" aria-hidden="true">P</span>Parreto</div>
        <div className="top-meta">A little more room to make</div>
      </header>
      <section className="hero">
        <div>
          <div className="eyebrow">A calmer kind of creative</div>
          <h1>Make the image you <span>imagined.</span></h1>
          <p className="hero-copy">Your ideas deserve a little room to play. Meet a thoughtful photo editor with the tools to take you from first thought to final frame.</p>
          <button className="launch-btn" onClick={() => setConfirmOpen(true)}>
            Launch Parreto <span className="arrow-circle"><ArrowRight size={15} aria-hidden="true" /></span>
          </button>
          <div className="trust-note"><span className="trust-dot" /> Free to use <span aria-hidden="true">·</span> Made for the desktop</div>
          <div className="feature-row">
            <span><WandSparkles size={15} /> Thoughtful tools</span>
            <span><Layers3 size={15} /> Layers that make sense</span>
            <span><Sparkles size={15} /> Your next idea</span>
          </div>
        </div>
        <div className="hero-art" aria-label="Parreto parrot mascot holding a sheet of paper">
          <div className="mascot-frame">
            <Image className="mascot-img" src="/parreto-mascot.png" alt="A green parrot holding up a blank sheet of paper" width={640} height={640} priority />
          </div>
          <div className="paper-note">A fresh canvas awaits<small>Pick up where you left off</small></div>
        </div>
      </section>
      <footer className="footer">Created by Adept Office</footer>
      {confirmOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmOpen(false) }}>
          <section className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="launch-title">
            <h2 id="launch-title">Ready to make something?</h2>
            <p>Parreto will open in a new window. You’ll land in your project library, where you can start a fresh canvas or pick up an idea.</p>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setConfirmOpen(false)}>Not yet</button>
              <button className="btn-primary" onClick={launchParreto}>Open Parreto <ArrowRight size={14} aria-hidden="true" /></button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
