import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Mono, Host_Grotesk } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

// Hallmark Console: Host Grotesk for everything a person reads, outreach copy included.
// Atkinson Hyperlegible Mono only for what was measured: scores, times, counts, ids, JSON.
const ui = Host_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ui",
  display: "swap",
});

const data = Atkinson_Hyperlegible_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-data",
  display: "swap",
});

export const metadata: Metadata = {
  title: "GTM Console",
  description: "Private ops console for the Personal GTM Engine",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    // --paper in app/tokens.css, as hex for the browser bar
    { media: "(prefers-color-scheme: light)", color: "#F5F3EF" },
    { media: "(prefers-color-scheme: dark)", color: "#0D1013" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${ui.variable} ${data.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          {children}
          {/* Top: the bottom edge holds the mobile tab bar and decision bar. */}
          <Toaster position="top-center" />
        </ThemeProvider>
      </body>
    </html>
  );
}
