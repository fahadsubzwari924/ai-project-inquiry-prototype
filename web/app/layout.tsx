import type { Metadata } from "next";
import localFont from "next/font/local";
import { DemoTourGate } from "@/components/demo-tour-gate";
import { DataNotice, SiteHeader, PRODUCT_NAME } from "@/components/site-header";
import { ToastProvider } from "@/components/toast";
import "./globals.css";

// Fonts come from npm (@fontsource), so the build needs no network.
const brand = localFont({
  src: "../node_modules/@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2",
  variable: "--font-brand",
  weight: "100 700",
  display: "swap",
});

const mono = localFont({
  src: [
    { path: "../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2", weight: "400" },
    { path: "../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2", weight: "500" },
  ],
  variable: "--font-brand-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${PRODUCT_NAME} | Which inquiries are worth a quote?`,
  description: "Review project inquiries against your own past projects, with links to every source record.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${brand.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-ground text-text">
        <ToastProvider>
          <SiteHeader />
          <DataNotice />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-8">{children}</main>
          <footer className="border-t border-border py-8 text-center text-xs text-muted">
            BriefDesk prototype with anonymized sample data.
          </footer>
          <DemoTourGate />
        </ToastProvider>
      </body>
    </html>
  );
}
