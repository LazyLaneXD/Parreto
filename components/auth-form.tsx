"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { FormEvent, useState } from "react"
import { authClient } from "@/lib/auth-client"

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const isSignUp = mode === "sign-up"

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    setLoading(true)
    const result = isSignUp
      ? await authClient.signUp.email({ name: name.trim(), email: email.trim(), password })
      : await authClient.signIn.email({ email: email.trim(), password })
    setLoading(false)
    if (result.error) {
      setError("We couldn’t complete that request. Check your details and try again.")
      return
    }
    router.replace("/app")
    router.refresh()
  }

  return (
    <main className="app-shell auth-shell">
      <header className="app-topbar"><a href="/" className="app-brand" style={{ color: "inherit", textDecoration: "none" }}><span className="brand-mark">P</span>Parreto</a><span className="top-meta">Your creative workspace</span></header>
      <section className="auth-card">
        <div className="eyebrow">Parreto account</div>
        <h1>{isSignUp ? "Make room for your ideas." : "Welcome back."}</h1>
        <p className="library-sub">{isSignUp ? "Create your account to save and return to your projects." : "Sign in to get back to your projects."}</p>
        <form onSubmit={submit} className="auth-form">
          {isSignUp && <label>Name<input value={name} onChange={(event) => setName(event.target.value)} required autoComplete="name" maxLength={100} /></label>}
          <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" maxLength={254} /></label>
          <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} maxLength={128} autoComplete={isSignUp ? "new-password" : "current-password"} /></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="create-btn auth-submit" type="submit" disabled={loading}>{loading ? "Please wait…" : isSignUp ? "Create account" : "Sign in"}<span aria-hidden="true">→</span></button>
        </form>
        <p className="auth-switch">{isSignUp ? "Already have an account? " : "New to Parreto? "}<Link href={isSignUp ? "/sign-in" : "/sign-up"}>{isSignUp ? "Sign in" : "Create an account"}</Link></p>
      </section>
    </main>
  )
}
