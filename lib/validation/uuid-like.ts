import { z } from "zod";

/**
 * Un id con la FORMA de uuid, no un uuid RFC 4122.
 *
 * `z.string().uuid()` exige los bits de versión y variante (el 3er grupo debe
 * empezar por 1–8, el 4º por 8/9/a/b). Los ids del catálogo están sembrados a
 * mano — `00000000-0000-0000-0002-000000000010` — así que NO los cumplen, y
 * `.uuid()` rechazaba cada variante y cada programa reales. Postgres acepta
 * cualquier uuid de 32 hex, y lo que hay que impedir aquí es que llegue basura
 * a la consulta, no imponer una versión concreta.
 */
export const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
