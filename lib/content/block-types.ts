/**
 * Los tipos de bloque que existen, en el orden en que el editor los ofrece.
 * Única lista del código: de aquí salen el tipo, la validación del servidor y la
 * paleta del editor.
 *
 * ⚠ La base tiene la suya en dos CHECK (migración 027): `program_day_blocks` y
 * `program_pillar_blocks`. Un tipo nuevo se añade allí y aquí a la vez. No son
 * iguales: el de los pilares no admite 'agendar', aunque el editor lo ofrezca.
 */
export const BLOCK_TYPES = [
  "text", "youtube", "pdf", "image", "exercise_list", "cardio_zone2", "cardio_zone3", "agendar",
] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];
