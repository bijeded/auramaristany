/**
 * Carga una página desde cero, sin el router: tras cambiar el acceso, el router puede tener guardado
 * un redirect viejo que `router.refresh()` no borra.
 */
export function loadPage(path: string): void {
  window.location.replace(path);
}
