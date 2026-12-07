type CommonsPage = {
  title?: string
  imageinfo?: Array<{
    thumburl?: string
    descriptionurl?: string
    extmetadata?: Record<string, { value?: string }>
  }>
}

const API_URL = "https://commons.wikimedia.org/w/api.php"
const USER_AGENT = "Parreto/1.0 (Wikimedia Commons image search)"
const MAX_MEDIA_BYTES = 5 * 1024 * 1024

function metadataText(value: unknown, maxLength = 240) {
  if (typeof value !== "string") return ""
  return value.replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ").trim().slice(0, maxLength)
}

function safeCommonsUrl(value: unknown) {
  if (typeof value !== "string") return ""
  try {
    const url = new URL(value)
    return url.protocol === "https:" && ["thumb.wikimedia.org", "upload.wikimedia.org"].includes(url.hostname) ? url.href : ""
  } catch { return "" }
}

function safeHttpsUrl(value: unknown) {
  if (typeof value !== "string") return ""
  try {
    const url = new URL(value)
    return url.protocol === "https:" ? url.href : ""
  } catch { return "" }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const media = params.get("media")

  if (media) {
    let imageUrl: URL
    try { imageUrl = new URL(media) } catch { return Response.json({ error: "Invalid image URL." }, { status: 400 }) }
    if (imageUrl.protocol !== "https:" || !["thumb.wikimedia.org", "upload.wikimedia.org"].includes(imageUrl.hostname) || !imageUrl.pathname.startsWith("/wikipedia/commons/thumb/") || media.length > 2000) {
      return Response.json({ error: "Only Wikimedia Commons thumbnails can be imported." }, { status: 400 })
    }
    try {
      const upstream = await fetch(imageUrl, {
        headers: { Accept: "image/png,image/jpeg,image/webp", "User-Agent": USER_AGENT },
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      })
      const contentType = upstream.headers.get("content-type")?.split(";")[0].toLowerCase() ?? ""
      const reportedLength = Number(upstream.headers.get("content-length") ?? 0)
      if (!upstream.ok || !["image/png", "image/jpeg", "image/webp"].includes(contentType) || reportedLength > MAX_MEDIA_BYTES) {
        return Response.json({ error: "This image could not be imported." }, { status: 502 })
      }
      const bytes = await upstream.arrayBuffer()
      if (bytes.byteLength > MAX_MEDIA_BYTES) return Response.json({ error: "This image is too large to import." }, { status: 413 })
      return new Response(bytes, {
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
          "X-Content-Type-Options": "nosniff",
        },
      })
    } catch {
      return Response.json({ error: "Wikimedia Commons could not be reached. Try again." }, { status: 502 })
    }
  }

  const query = (params.get("q") ?? "").trim().slice(0, 100)
  if (query.length < 2) return Response.json({ results: [] })

  const url = new URL(API_URL)
  url.search = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: `filetype:bitmap ${query}`,
    gsrnamespace: "6",
    gsrlimit: "18",
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl|UsageTerms",
    iiurlwidth: "720",
    format: "json",
    formatversion: "2",
  }).toString()

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 300 },
    })
    if (!response.ok) return Response.json({ error: "Image search is temporarily unavailable." }, { status: 502 })
    const payload = await response.json() as { query?: { pages?: CommonsPage[] } }
    const results = (payload.query?.pages ?? []).flatMap((page) => {
      const info = page.imageinfo?.[0]
      const thumbUrl = safeCommonsUrl(info?.thumburl)
      if (!thumbUrl || !page.title || !info?.descriptionurl) return []
      const meta = info.extmetadata ?? {}
      const pageUrl = info.descriptionurl
      if (!pageUrl.startsWith("https://commons.wikimedia.org/")) return []
      return [{
        title: page.title.replace(/^File:/, "").slice(0, 180),
        thumbUrl,
        pageUrl,
        author: metadataText(meta.Artist?.value, 160) || "Creator not listed",
        license: metadataText(meta.LicenseShortName?.value || meta.UsageTerms?.value, 80) || "See file page",
        licenseUrl: safeHttpsUrl(meta.LicenseUrl?.value) || "https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia",
      }]
    })
    return Response.json({ results }, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } })
  } catch {
    return Response.json({ error: "Image search is temporarily unavailable. Try again." }, { status: 502 })
  }
}
