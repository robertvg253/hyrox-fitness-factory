import type { Metadata, Viewport } from "next";
import { Rubik, Barlow_Condensed } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/providers/ToastProvider";

const rubik = Rubik({
  subsets: ["latin"],
  variable: "--font-rubik",
  display: "swap",
});

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["700", "800", "900"],
  variable: "--font-barlow-condensed",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Hyrox Competition Tracker",
  description: "Plataforma de Gestión de Competiciones Hyrox",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${rubik.variable} ${barlowCondensed.variable} h-full antialiased`}
    >
      <body
        className={`${rubik.variable} ${barlowCondensed.variable} ${rubik.className} antialiased text-white min-h-screen bg-[#080808]`}
      >
        <ToastProvider />
        {children}
      </body>
    </html>
  );
}
