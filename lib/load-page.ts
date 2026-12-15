/**
 * Carga una página desde cero, en vez de navegar con el router.
 *
 * Para cuando acaba de cambiar a qué tiene acceso la persona: el router puede
 * tener guardado un redirect de antes del cambio, y `router.refresh()` no lo
 * borra.
 */
export function loadPage(path: string): void {
  window.location.replace(path);
}
