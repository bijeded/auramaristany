import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { mexicoDay } from "@/lib/calendar-day";
import { serverNow } from "@/lib/content/server-today";
import { candidatePeriodKeys, evaluateNotices, resolveMaxPerRun } from "@/lib/cron/notice-rules";
import {
  NoticeQueryError,
  claimNotice,
  getAdminSenderId,
  getAgendarCells,
  getNoticeCandidates,
  getNoticeTemplates,
  getSentKeys,
  insertNoticeMessage,
  releaseNotice,
} from "@/lib/cron/notice-queries";
import { sendNewMessageEmailBatch } from "@/lib/email/send";

/**
 * Mensajes automáticos, a diario por Vercel Cron. La decisión vive en `lib/cron/notice-rules.ts`;
 * esta ruta autentica, orquesta y reporta.
 * ⚠ Envía correo a todas las clientas sin intervención: `?dryRun=1`, un tope por corrida y el
 * interruptor `is_active` de cada plantilla.
 */

export const dynamic = "force-dynamic";

/** Margen de sobra: un corte a mitad deja claves reclamadas sin mensaje. */
export const maxDuration = 300;

/** Comparación en tiempo constante para no filtrar el secreto byte a byte. */
function secretMatches(header: string | null, secret: string): boolean {
  if (!header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !secretMatches(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const dryRun = new URL(request.url).searchParams.get("dryRun") === "1";
  const now = serverNow();
  const today = mexicoDay(now);
  const maxPerRun = resolveMaxPerRun(process.env.AUTOMATED_MESSAGES_MAX_PER_RUN);

  try {
    const templates = await getNoticeTemplates();
    if (!templates) {
      return NextResponse.json({ error: "No se pudieron leer las plantillas" }, { status: 500 });
    }

    const [cells, candidates] = await Promise.all([getAgendarCells(), getNoticeCandidates(now)]);
    const sentKeys = await getSentKeys(
      candidates.map((c) => c.profile_id),
      candidatePeriodKeys(candidates, today)
    );

    const intents = evaluateNotices(candidates, cells, sentKeys, templates, today);

    if (intents.length > maxPerRun) {
      console.error(
        `[cron/automated-messages] ABORTADO: ${intents.length} avisos supera el tope de ${maxPerRun}`
      );
      return NextResponse.json(
        {
          error: "Demasiados avisos en una sola corrida; no se envió nada",
          wouldSend: intents.length,
          cap: maxPerRun,
        },
        { status: 500 }
      );
    }

    if (dryRun) {
      // Sólo agregados: el `period_key` de inactividad es la última actividad de una clienta.
      return NextResponse.json({
        dryRun: true,
        candidates: candidates.length,
        agendarCells: cells.size,
        wouldSend: intents.length,
        byRule: countByRule(intents.map((i) => i.rule)),
      });
    }

    const senderId = await getAdminSenderId();
    const delivered: { email: string; subject: string; body: string }[] = [];
    let claimed = 0;
    let alreadySent = 0;
    let failed = 0;

    for (const intent of intents) {
      // Reclamar antes de enviar.
      const claim = await claimNotice(intent.profile_id, intent.rule, intent.period_key);
      if (claim === "already_sent") {
        alreadySent += 1;
        continue;
      }
      if (claim === "error") {
        failed += 1;
        continue;
      }
      claimed += 1;

      const ok = await insertNoticeMessage({
        senderId,
        profileId: intent.profile_id,
        subject: intent.subject,
        body: intent.body,
      });
      // Sin mensaje in-app no hay correo: apuntaría a algo inexistente.
      if (ok) {
        delivered.push({ email: intent.email, subject: intent.subject, body: intent.body });
      } else {
        // Libera la clave para que la próxima corrida reintente.
        await releaseNotice(intent.profile_id, intent.rule, intent.period_key);
        failed += 1;
      }
    }

    await sendNewMessageEmailBatch(delivered);

    return NextResponse.json({
      candidates: candidates.length,
      matched: intents.length,
      // Mensajes in-app escritos, no correos entregados (el correo es best-effort).
      inAppSent: delivered.length,
      claimed,
      skippedAlreadySent: alreadySent,
      failed,
      byRule: countByRule(intents.map((i) => i.rule)),
    });
  } catch (e) {
    if (e instanceof NoticeQueryError) {
      console.error("[cron/automated-messages]", e.message);
      return NextResponse.json({ error: e.message }, { status: 500 });
    }
    console.error("[cron/automated-messages] fallo inesperado", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Fallo al procesar los avisos" }, { status: 500 });
  }
}

function countByRule(rules: string[]): Record<string, number> {
  return rules.reduce<Record<string, number>>((acc, r) => {
    acc[r] = (acc[r] ?? 0) + 1;
    return acc;
  }, {});
}
