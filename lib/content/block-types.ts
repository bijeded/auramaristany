/**
 * Los tipos de bloque, en el orden en que el editor los ofrece. Única lista del código.
 * ⚠ La base tiene la suya en dos CHECK (migración 027): un tipo nuevo se añade allí y aquí a la vez (regla 7).
 */
export const BLOCK_TYPES = [
  "text", "youtube", "pdf", "image", "exercise_list", "cardio_zone2", "cardio_zone3", "agendar",
] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];

/** Todos menos 'agendar', que abre la reserva en días concretos; su CHECK tampoco lo admite. */
export const PILLAR_BLOCK_TYPES = BLOCK_TYPES.filter((t) => t !== "agendar");
