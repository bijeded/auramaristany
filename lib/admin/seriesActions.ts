"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "./auth";
import { logAndGeneric } from "./errors";
import { uuidLike } from "@/lib/validation/uuid-like";

type SupabaseLike = Awaited<ReturnType<typeof requireAdmin>> & { ok: true } extends {
  supabase: infer S;
}
  ? S
  : never;

/** `field: "ordinal"`: el error es del campo Mes #, para pintarlo inline. */
export interface SeriesActionResult {
  error?: string;
  field?: "ordinal";
}

/**
 * Una posición: qué variante muestra la serie y en qué mes. Por fila, porque la misma serie puede
 * ser Mes 1 en una variante y Mes 4 en otra.
 */
export interface SeriesMappingInput {
  variantId: string;
  ordinal: number;
}

export interface CreateSeriesInput {
  title: string;
  description?: string | null;
  mappings: SeriesMappingInput[];
}

export interface UpdateSeriesInput {
  title: string;
  description?: string | null;
  published: boolean;
  mappings: SeriesMappingInput[];
}

const TITLE_MAX = 120;
const DESCRIPTION_MAX = 1000;

// Desde 1: `months_elapsed` empieza en 1, así que un Mes 0 sería inalcanzable.
const mappingSchema = z.object({
  variantId: uuidLike,
  ordinal: z.number().int().min(1).max(240),
});

const baseSchema = {
  title: z.string().trim().min(1).max(TITLE_MAX),
  description: z.string().trim().max(DESCRIPTION_MAX).nullable().optional(),
  // Tope finito: un `.in()` enorme se truncaría por paginación.
  mappings: z.array(mappingSchema).min(1).max(50),
};

const idSchema = z.object({
  seriesId: uuidLike,
  programId: uuidLike,
});

const createSchema = z.object(baseSchema);
const updateSchema = z.object({ ...baseSchema, published: z.boolean() });

/** 23505 en `variant_series_map`: esa variante ya tiene una serie en esa posición. */
/** Nombra la variante y el mes que chocaron, consultados después del 23505; si falla, mensaje genérico. */
async function positionTakenMessage(
  supabase: SupabaseLike,
  mappings: SeriesMappingInput[],
  excludeSeriesId?: string
): Promise<string> {
  const months = Array.from(new Set(mappings.map((m) => m.ordinal))).sort((a, b) => a - b);
  const generic =
    months.length === 1
      ? `Ya existe un Mes ${months[0]} en alguna de las variantes elegidas.`
      : `Alguna de las variantes elegidas ya tiene ocupado uno de esos meses.`;

  // Acotado a los meses en juego: sin `.in(ordinal)`, pasadas 1000 filas la que chocó podría no llegar.
  const { data } = await supabase
    .from("variant_series_map")
    .select("program_variant_id, series_id, ordinal, program_variants(name)")
    .in("program_variant_id", mappings.map((m) => m.variantId))
    .in("ordinal", months);

  // keep: variant_series_map JOIN program_variants — forma del join no inferida.
  const rows = (data ?? []) as unknown as {
    program_variant_id: string;
    series_id: string;
    ordinal: number;
    program_variants: { name: string } | null;
  }[];

  for (const m of mappings) {
    const clash = rows.find(
      (r) =>
        r.program_variant_id === m.variantId &&
        r.ordinal === m.ordinal &&
        r.series_id !== excludeSeriesId
    );
    if (clash?.program_variants?.name) {
      return `${clash.program_variants.name} ya tiene un Mes ${m.ordinal}.`;
    }
  }
  return generic;
}

/** Mensaje por campo; `field` para que el modal pinte el error del mes inline, como con el 23505. */
function validationFailure(error: z.ZodError): SeriesActionResult {
  const path = error.issues[0]?.path.join(".") ?? "";
  if (path === "mappings") {
    return { error: "Elige al menos una variante para esta serie." };
  }
  if (path.startsWith("mappings") && path.endsWith("ordinal")) {
    return {
      error: "El mes debe ser un número entero mayor o igual a 1.",
      field: "ordinal",
    };
  }
  if (path.startsWith("mappings")) return { error: "Variante no válida." };
  if (path === "title") return { error: "El título es requerido (máximo 120 caracteres)." };
  if (path === "description") {
    return { error: "La descripción es demasiado larga (máximo 1000 caracteres)." };
  }
  return { error: "Revisa los datos de la serie." };
}

/**
 * Integridad, no privilegio: nada en la base impide mapear una serie del programa A a una variante
 * de B, y sus clientes recibirían contenido de A.
 */
async function variantsBelongToProgram(
  supabase: SupabaseLike,
  programId: string,
  mappings: SeriesMappingInput[]
): Promise<boolean> {
  const variantIds = Array.from(new Set(mappings.map((m) => m.variantId)));
  const { data, error } = await supabase
    .from("program_variants")
    .select("id")
    .eq("program_id", programId)
    .in("id", variantIds);

  if (error) return false;
  return ((data ?? []) as { id: string }[]).length === variantIds.length;
}

export async function createSeries(
  programId: string,
  data: CreateSeriesInput
): Promise<SeriesActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return { error: auth.error };

  // Sin variante, la serie no tiene posición en ningún currículo.
  const parsed = createSchema.safeParse(data);
  if (!parsed.success) {
    return validationFailure(parsed.error);
  }
  const input = parsed.data;
  const supabase = auth.supabase;

  if (!uuidLike.safeParse(programId).success) {
    return { error: "Programa no válido." };
  }
  if (!(await variantsBelongToProgram(supabase, programId, input.mappings))) {
    return { error: "Variante no válida." };
  }

  // Serie y mapeos en una llamada (migración 022): un 23505 deshace también el insert de la serie.
  // keep: rpc tipado en el CLIENTE, no en el método (regla 10).
  const client = supabase as unknown as {
    rpc: (
      fn: string,
      args: {
        p_program_id: string;
        p_title: string;
        p_description: string | null;
        p_mappings: { program_variant_id: string; ordinal: number }[];
      }
    ) => Promise<{ data: string | null; error: { code?: string; message: string } | null }>;
  };
  const { error } = await client.rpc("create_series_with_mappings", {
    p_program_id: programId,
    p_title: input.title,
    p_description: input.description ?? null,
    p_mappings: input.mappings.map((m) => ({ program_variant_id: m.variantId, ordinal: m.ordinal })),
  });

  if (error) {
    if (error.code === "23505") {
      return {
        error: await positionTakenMessage(supabase, input.mappings),
        field: "ordinal",
      };
    }
    return { error: logAndGeneric("createSeries", error) };
  }

  revalidatePath(`/admin/content/${programId}`);
  return {};
}

export async function updateSeries(
  seriesId: string,
  programId: string,
  data: UpdateSeriesInput
): Promise<SeriesActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return { error: auth.error };

  const parsed = updateSchema.safeParse(data);
  if (!parsed.success) {
    return validationFailure(parsed.error);
  }
  const input = parsed.data;
  const supabase = auth.supabase;

  if (!idSchema.safeParse({ seriesId, programId }).success) {
    return { error: "Serie no válida." };
  }
  // Acotado al programa antes de borrar mapeos.
  const { data: owned } = await supabase
    .from("program_series")
    .select("id")
    .eq("id", seriesId)
    .eq("program_id", programId)
    .maybeSingle();
  if (!owned) return { error: "Serie no válida." };

  if (!(await variantsBelongToProgram(supabase, programId, input.mappings))) {
    return { error: "Variante no válida." };
  }

  // Mapeos y metadatos en una llamada (migración 021): un 23505 deshace el delete y el update.
  // keep: rpc tipado en el CLIENTE, no en el método (regla 10).
  const client = supabase as unknown as {
    rpc: (
      fn: string,
      args: {
        p_series_id: string;
        p_mappings: { program_variant_id: string; ordinal: number }[];
        p_title: string;
        p_description: string | null;
        p_published: boolean;
      }
    ) => Promise<{ error: { code?: string; message: string } | null }>;
  };
  const { error } = await client.rpc("update_series_with_mappings", {
    p_series_id: seriesId,
    p_mappings: input.mappings.map((m) => ({ program_variant_id: m.variantId, ordinal: m.ordinal })),
    p_title: input.title,
    p_description: input.description ?? null,
    p_published: input.published,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        error: await positionTakenMessage(supabase, input.mappings, seriesId),
        field: "ordinal",
      };
    }
    return { error: logAndGeneric("updateSeries", error) };
  }

  revalidatePath(`/admin/content/${programId}`);
  return {};
}

/**
 * Borra la serie en orden por FKs: días y registros no tienen cascade.
 * ⚠ Borra también los `progress_logs` de sus días (entrenamientos de clientes); el diálogo lo advierte.
 */
export async function deleteSeries(
  seriesId: string,
  programId: string
): Promise<SeriesActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return { error: auth.error };
  // Los ids vienen del cliente.
  if (!idSchema.safeParse({ seriesId, programId }).success) {
    return { error: "Serie no válida." };
  }
  const supabase = auth.supabase;

  // Acotado al programa: una serie de otro programa no se borra desde aquí.
  const { data: owned } = await supabase
    .from("program_series")
    .select("id")
    .eq("id", seriesId)
    .eq("program_id", programId)
    .maybeSingle();
  if (!owned) return { error: "Serie no válida." };

  const { data: rawDays, error: daysReadError } = await supabase
    .from("program_days")
    .select("id")
    .eq("series_id", seriesId);

  if (daysReadError) return { error: logAndGeneric("deleteSeries.readDays", daysReadError) };

  const dayIds = ((rawDays ?? []) as { id: string }[]).map((d) => d.id);

  if (dayIds.length > 0) {
    const { error: logsError } = await supabase
      .from("progress_logs")
      .delete()
      .in("program_day_id", dayIds);
    if (logsError) return { error: logAndGeneric("deleteSeries.deleteLogs", logsError) };

    const { error: daysError } = await supabase
      .from("program_days")
      .delete()
      .eq("series_id", seriesId);
    if (daysError) return { error: logAndGeneric("deleteSeries.deleteDays", daysError) };
  }

  const { error: mapError } = await supabase
    .from("variant_series_map")
    .delete()
    .eq("series_id", seriesId);

  if (mapError) return { error: logAndGeneric("deleteSeries.deleteMap", mapError) };

  const { error } = await supabase
    .from("program_series")
    .delete()
    .eq("id", seriesId);

  if (error) return { error: logAndGeneric("deleteSeries.delete", error) };

  revalidatePath(`/admin/content/${programId}`);
  return {};
}
