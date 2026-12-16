// lib/content/cardio.ts
/**
 * Zonas de cardio: porcentajes de la frecuencia cardiaca máxima estimada
 * (220 - edad). De aquí salen el rango y la marca de la barra.
 */
const CARDIO_ZONES = {
  2: { from: 60, to: 70 },
  3: { from: 70, to: 80 },
} as const;

export type CardioZone = keyof typeof CARDIO_ZONES;

export interface CardioRange {
  suelo: number | null;
  cielo: number | null;
}

/** Fórmula fija; no se persiste. Devuelve enteros redondeados. */
export function cardioRange(zone: CardioZone, edad: number): CardioRange {
  if (!Number.isFinite(edad) || edad <= 0) {
    return { suelo: null, cielo: null };
  }
  const fcMax = 220 - edad;
  const { from, to } = CARDIO_ZONES[zone];
  // Numerador entero (x*70/100) para evitar errores de punto flotante
  // (p.ej. 175*0.7 = 122.4999… redondearía a 122 en vez de 123).
  return {
    suelo: Math.round((fcMax * from) / 100),
    cielo: Math.round((fcMax * to) / 100),
  };
}

/** Posición de la zona, en %, sobre una barra que va del 50% al 100% de la FC máxima. */
export function zoneBar(zone: CardioZone): { left: number; width: number } {
  const { from, to } = CARDIO_ZONES[zone];
  return { left: (from - 50) * 2, width: (to - from) * 2 };
}
