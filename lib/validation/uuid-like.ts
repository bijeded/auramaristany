import { z } from "zod";

/**
 * Un id con forma de uuid, no un uuid RFC 4122: los ids sembrados a mano
 * (`00000000-0000-0000-0002-000000000010`) no cumplen `z.string().uuid()` (regla 4).
 */
export const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
