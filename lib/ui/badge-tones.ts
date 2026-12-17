/**
 * Los tonos de toda insignia, en admin y portal. Sólo referencias `var()` a `app/globals.css`;
 * `__tests__/badge-contrast.test.ts` exige 4.5:1 en cada uno. El texto usa los tokens `-text`.
 */
export type BadgeTone = { bg: string; color: string };

export const BADGE_TONE = {
  success: { bg: "var(--exito-tint)", color: "var(--exito-text)" },
  lavender: { bg: "var(--lavanda-soft)", color: "var(--lavanda-text)" },
  danger: { bg: "var(--error-tint)", color: "var(--error-text)" },
  warning: { bg: "var(--ambar-tint)", color: "var(--ambar-text)" },
  neutral: { bg: "var(--gris-claro)", color: "var(--gris-texto)" },
} as const satisfies Record<string, BadgeTone>;
