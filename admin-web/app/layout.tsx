import type { Metadata } from "next";
import { El_Messiri, IBM_Plex_Sans_Arabic } from "next/font/google";
import { Providers } from "./providers";
import "./globals.css";

// Both families draw Arabic and Latin, so the two languages share one voice.
// El Messiri's flared strokes echo the Cyrene wordmark.
const display = El_Messiri({
  subsets: ["arabic", "latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const body = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});


export const metadata: Metadata = {
  title: "CYRENE Residence — Administration",
  description: "Operations console for Cyrene Residence, Ras Gamila, Sharm El Sheikh.",
  icons: "/logo/cyrene.png",
};

// Applies the saved language, theme and menu width before the first paint.
const bootScript = `try{var d=document.documentElement,s=localStorage;if(s.getItem("cyrene-locale")==="en"){d.lang="en";d.dir="ltr"}d.dataset.cyreneTheme=s.getItem("cyrene-theme")==="dark"?"dark":"light";d.dataset.cyreneNav=s.getItem("cyrene-nav")==="compact"?"compact":"full"}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body className={`${display.variable} ${body.variable} font-sans`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
