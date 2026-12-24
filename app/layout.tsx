import type { Metadata } from "next";
import { Hind, Oswald } from "next/font/google";
import "./globals.css";

// Se sirven desde este dominio; `globals.css` las usa en --font-head y --font-body.
const oswald = Oswald({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-oswald",
});
const hind = Hind({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
  variable: "--font-hind",
  // Medido: precargar sus cinco pesos retrasa el primer pintado.
  preload: false,
});

export const metadata: Metadata = {
  title: "Aura Maristany — Portal",
  description: "Tu programa de bienestar integral",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" className={`${oswald.variable} ${hind.variable}`}>
      <body>{children}</body>
    </html>
  );
}
