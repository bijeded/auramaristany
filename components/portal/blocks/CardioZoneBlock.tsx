"use client";
import { useId, useState } from "react";
import { HeartPulse } from "lucide-react";
import { cardioRange, zoneBar, type CardioZone } from "@/lib/content/cardio";

export function CardioZoneBlock({ zone }: { zone: CardioZone }) {
  const id = useId();
  const [edad, setEdad] = useState("");
  const edadNum = Number(edad);
  const valid = edad !== "" && Number.isFinite(edadNum) && edadNum >= 18 && edadNum <= 110;
  const { suelo, cielo } = valid ? cardioRange(zone, edadNum) : { suelo: null, cielo: null };
  const bar = zoneBar(zone);

  return (
    <div className="mb-6 rounded-xl p-4" style={{ background: "var(--lavanda-tint)" }}>
      <div className="flex items-center gap-2 mb-3 font-head" style={{ color: "var(--lavanda-dark)" }}>
        <HeartPulse size={18} /> <span id={`${id}-title`}>Calculadora Cardio Zona {zone}</span>
      </div>
      <label id={`${id}-label`} htmlFor={id} className="block font-body text-sm mb-1 text-center">Tu edad (años)</label>
      {/* Un día puede llevar las dos zonas: el nombre del campo incluye la suya. */}
      <input id={id} aria-labelledby={`${id}-label ${id}-title`} type="number" inputMode="numeric" min={18} max={110} value={edad}
        onChange={(e) => setEdad(e.target.value)}
        className="rounded-lg border px-3 py-2 font-body text-sm w-32 mx-auto block text-center"
        style={{ borderColor: "var(--gris-linea)", minHeight: 44 }} />
      {edad !== "" && !valid && (
        <p className="mt-2 font-body" style={{ color: "var(--error)", fontSize: 13 }}>
          Ingresa una edad adecuada.
        </p>
      )}
      {suelo !== null && cielo !== null && (
        <div className="mt-4 text-center">
          <div
            className="font-head"
            style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.1, color: "var(--lavanda-dark)" }}
          >
            {suelo} – {cielo}
          </div>
          <div
            className="font-body mt-1"
            style={{ fontSize: 12, color: "var(--gris-texto)" }}
          >
            pulsaciones por minuto
          </div>
          {/* Illustrative gauge: track spans 50%–100% of max HR, with the zone highlighted */}
          <div
            className="relative mx-auto mt-4 rounded-full overflow-hidden"
            style={{ height: 10, maxWidth: 240, background: "var(--blanco)" }}
          >
            <div
              className="absolute top-0 h-full rounded-full"
              style={{
                left: `${bar.left}%`,
                width: `${bar.width}%`,
                background: "var(--lavanda)",
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
