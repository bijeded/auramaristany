import { Hind, Oswald } from "next/font/google";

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

/** Para el `<html>` de `layout.tsx` y el de `global-error.tsx`, que lo reemplaza. */
export const fontVariables = `${oswald.variable} ${hind.variable}`;
