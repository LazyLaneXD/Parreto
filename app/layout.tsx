import type { Metadata, Viewport } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "Parreto — Make the image you imagined",
  description: "A thoughtful, free photo editor for your next big idea. Created by Adept Office.",
  applicationName: "Parreto",
  authors: [{ name: "Adept Office" }],
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f8f9f5",
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className="bg-background"><body>{children}</body></html>
}
