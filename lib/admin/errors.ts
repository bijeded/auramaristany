// Mensaje genérico de las acciones admin: no filtra detalles de Postgres (regla 6); el error real va al log.
export const ADMIN_GENERIC_ERROR = "No se pudo completar la operación. Intenta más tarde.";

export function logAndGeneric(context: string, error: unknown): string {
  console.error(`[${context}]`, error);
  return ADMIN_GENERIC_ERROR;
}
