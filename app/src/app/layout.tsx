import type { Metadata } from "next";
// Fontsource bundles these fonts with the app, so builds and visitors need no Google Fonts connection.
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "@fontsource-variable/public-sans/wght.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "./globals.css";
import { Providers } from "./providers";

const appUrl = process.env.NEXT_PUBLIC_APP_URL;
let metadataBase: URL | undefined;
try { if (appUrl) { const url = new URL(appUrl); if (url.protocol === "https:" || url.protocol === "http:") metadataBase = url; } } catch { /* Leave relative metadata for local use. */ }
export const metadata: Metadata = {
  metadataBase,
  openGraph: { images: [{ url: "/og.png", width: 1200, height: 630, alt: "Lex: spending mandates for AI agents" }] },
  twitter: { card: "summary_large_image", images: [{url: "/og.png", alt: "Lex: spending mandates for AI agents"}] },
  title: "Lex: spending mandates for AI agents",
  description: "Spending rules for AI agents, enforced by a contract on HashKey Chain. Authorized payment decisions are recorded as receipts.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
