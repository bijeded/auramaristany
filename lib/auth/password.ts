const MIN_LENGTH = 8;

/** Qué le falta a una contraseña nueva, o `null` si sirve. La usan el registro y el restablecimiento. */
export function newPasswordError(password: string, confirm: string): string | null {
  if (password !== confirm) return "Las contraseñas no coinciden.";
  if (password.length < MIN_LENGTH) {
    return `La contraseña debe tener al menos ${MIN_LENGTH} caracteres.`;
  }
  return null;
}
