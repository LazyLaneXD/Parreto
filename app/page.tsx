"use client"

import Image from "next/image"
import { useState } from "react"
import { ArrowRight, Layers3, Sparkles, WandSparkles } from "lucide-react"

export default function HomePage() {
  const [popupBlocked, setPopupBlocked] = useState(false)

  function launchParreto() {
    const opened = window.open("/app", "_blank", "popup=yes,width=1280,height=850,resizable=yes,scrollbars=yes")
    if (opened) opened.opener = null
    setPopupBlocked(!opened)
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
          <button className="launch-btn" onClick={launchParreto}>
            Launch Parreto <span className="arrow-circle"><ArrowRight size={15} aria-hidden="true" /></span>
          </button>
          {popupBlocked && <p role="alert">Your browser blocked the window. Allow pop-ups for this site, or <a href="/app">open Parreto here</a>.</p>}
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
    </main>
  )
}
