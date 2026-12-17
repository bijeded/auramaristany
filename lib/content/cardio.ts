/** Zonas de cardio, en % de la frecuencia cardiaca máxima estimada (220 - edad). */
const CARDIO_ZONES = {
  2: { from: 60, to: 70 },
  3: { from: 70, to: 80 },
} as const;

export type CardioZone = keyof typeof CARDIO_ZONES;

export interface CardioRange {
  suelo: number | null;
  cielo: number | null;
}

export function cardioRange(zone: CardioZone, edad: number): CardioRange {
  if (!Number.isFinite(edad) || edad <= 0) {
    return { suelo: null, cielo: null };
  }
  const fcMax = 220 - edad;
  const { from, to } = CARDIO_ZONES[zone];
  // Numerador entero: 175*0.7 = 122.4999… redondearía a 122 en vez de 123.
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
