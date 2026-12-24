"use client";

import { ErrorMessage, type ErrorPageProps } from "@/components/status/ErrorMessage";
import { fontVariables } from "./fonts";
import "./globals.css";

/** Falla del layout raíz: esta página lo reemplaza, así que trae su propio `<html>`, estilos y fuentes. */
export default function GlobalError({ retry }: ErrorPageProps) {
  return (
    <html lang="es" className={fontVariables}>
      <body>
        {/* Aquí no hay `metadata`: sin esto, la pestaña muestra la dirección. */}
        <title>Aura Maristany — Portal</title>
        <ErrorMessage retry={retry} fullScreen />
      </body>
    </html>
  );
}
