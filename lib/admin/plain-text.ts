/**
 * El lado lector de `sanitizePlainText`, que escapa entidades al guardar: React escapa otra vez, y
 * sin decodificar se vería `&amp;` (regla 18). Módulo aparte para no meter `sanitize-html` en el
 * bundle del cliente. `&amp;` va al final para que `&amp;lt;` quede en `&lt;`.
 * ⚠ El resultado puede tener forma de HTML: sólo a sinks que escapan, nunca a `dangerouslySetInnerHTML`
 * ni al HTML crudo de un correo.
 */
export function decodePlainText(input: string): string {
  return input
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}
