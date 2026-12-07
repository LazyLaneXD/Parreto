"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { ExternalLink, ImagePlus, LoaderCircle, Search, X } from "lucide-react"

export type CommonsImage = {
  title: string
  thumbUrl: string
  pageUrl: string
  author: string
  license: string
  licenseUrl: string
}

type SearchResponse = { results: CommonsImage[]; error?: string }
type Props = { open: boolean; onClose: () => void; onAddImage: (image: CommonsImage) => Promise<boolean> }
const fetcher = async (url: string): Promise<SearchResponse> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error("Search is temporarily unavailable.")
  return response.json()
}

export default function ImageSearchDialog({ open, onClose, onAddImage }: Props) {
  const [query, setQuery] = useState("")
  const [debouncedQuery, setDebouncedQuery] = useState("")
  const [adding, setAdding] = useState<string | null>(null)
  const { data, error, isLoading } = useSWR<SearchResponse>(open && debouncedQuery.length >= 2 ? `/api/image-search?q=${encodeURIComponent(debouncedQuery)}` : null, fetcher, { keepPreviousData: true })

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [query])

  if (!open) return null

  async function add(image: CommonsImage) {
    setAdding(image.title)
    const added = await onAddImage(image)
    setAdding(null)
    if (added) onClose()
  }

  return (
    <div className="image-search-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="image-search-dialog" role="dialog" aria-modal="true" aria-labelledby="image-search-title" onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onClose() } }}>
        <header className="image-search-header">
          <div><p className="image-search-eyebrow">Wikimedia Commons</p><h2 id="image-search-title">Find an image</h2></div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Close image search"><X size={18} /></button>
        </header>
        <label className="image-search-input"><Search size={17} aria-hidden="true" /><span className="sr-only">Search images</span><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try ‘mountain lake’ or ‘red fox’" /></label>
        <p className="image-search-note">Free-use files from Commons. Review each file&apos;s license before publishing.</p>
        <div className="image-search-results" aria-live="polite">
          {query.trim().length < 2 ? <p className="image-search-empty">Enter at least two characters to search.</p> : isLoading ? <p className="image-search-empty"><LoaderCircle size={16} className="spin" /> Searching Commons…</p> : error ? <p className="image-search-empty">{error.message}</p> : data?.results.length ? data.results.map((image) => (
            <article className="commons-result" key={image.pageUrl}>
              <img src={image.thumbUrl} alt={image.title} loading="lazy" />
              <div className="commons-result-body">
                <h3 title={image.title}>{image.title}</h3>
                <p>{image.author}</p>
                <p><a href={image.licenseUrl} target="_blank" rel="noreferrer">{image.license} <ExternalLink size={11} aria-hidden="true" /></a></p>
                <div className="commons-result-actions">
                  <button className="commons-add-button" type="button" onClick={() => void add(image)} disabled={adding !== null}>
                    {adding === image.title ? <LoaderCircle size={14} className="spin" /> : <ImagePlus size={14} />} Add to canvas
                  </button>
                  <a href={image.pageUrl} target="_blank" rel="noreferrer" aria-label={`View ${image.title} on Wikimedia Commons`}><ExternalLink size={15} /></a>
                </div>
              </div>
            </article>
          )) : data ? <p className="image-search-empty">No matches yet. Try a broader search.</p> : null}
        </div>
        <footer className="image-search-footer">Search results include attribution details in the selected layer.</footer>
      </section>
    </div>
  )
}
