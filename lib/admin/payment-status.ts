import { BADGE_TONE } from "@/lib/ui/badge-tones";

// Por estado de invoice de Stripe. No se exporta: se pasa siempre por `paymentStatusBadge`.
const STATUS_LABEL: Record<string, { text: string; bg: string; color: string }> = {
  paid: { text: "Pagado", ...BADGE_TONE.success },
  open: { text: "Pendiente", ...BADGE_TONE.warning },
  void: { text: "Anulado", ...BADGE_TONE.neutral },
  uncollectible: { text: "Fallido", ...BADGE_TONE.danger },
};

/**
 * La insignia de un pago en todas las pantallas. Un status desconocido se muestra con su nombre y en
 * neutro, nunca como "Pendiente".
 */
export function paymentStatusBadge(status: string): { text: string; bg: string; color: string } {
  return STATUS_LABEL[status] ?? { text: status, ...BADGE_TONE.neutral };
}
