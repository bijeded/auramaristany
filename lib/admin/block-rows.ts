import type { Json } from "@/lib/supabase/types";
import { sanitizeRichText } from "./sanitize-html";

export interface SaveBlockInput {
  block_type: string;
  content: Record<string, unknown>;
}

export interface BlockRow {
  block_type: string;
  sort_order: number;
  content: Json;
}

/** Los bloques del editor, en su orden y con el HTML de los de texto ya limpio (regla 4), listos para guardar. */
export function toBlockRows(blocks: SaveBlockInput[]): BlockRow[] {
  return blocks.map(({ block_type, content }, sort_order) => ({
    block_type,
    sort_order,
    content: (block_type === "text" && typeof content.html === "string"
      ? { ...content, html: sanitizeRichText(content.html) }
      : content) as Json,
  }));
}
