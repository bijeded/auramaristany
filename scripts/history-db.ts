/**
 * history-db.ts — Lee los meses que ya cursó Paulina y escribe su historial (ver
 * history-seed.ts para el plan puro). Lo usan el seed completo y `--history-only`.
 *
 * Del catálogo sólo LEE. Corre con service-role, sin RLS: `published` se filtra
 * a mano (regla 12).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { mexicoDay } from '../lib/calendar-day'
import { ACCESS_STATES } from '../lib/content/subscription-access'
import { monthPeriods, planHistory, type PlannedLog, type SeedDay } from './history-seed'

/** Cliente con historial, del Mes 1 a hoy (sigue el contenido que Aura capturó). */
export const HISTORY_CLIENT = 'pau.escobar@test.aura.mx'

/** Su historial completo, y los meses que no tienen de dónde salir. */
export async function planClientHistory(
  supabase: SupabaseClient,
  sub: { variantId: string; months: number; periodStart: Date; periodEnd: Date; today: Date }
): Promise<{ logs: PlannedLog[]; emptyMonths: number[] }> {
  const logs: PlannedLog[] = []
  const emptyMonths: number[] = []
  for (const period of monthPeriods(sub)) {
    const monthLogs = await planMonth(supabase, { ...period, variantId: sub.variantId, today: sub.today })
    if (!monthLogs.length) emptyMonths.push(period.month)
    logs.push(...monthLogs)
  }
  return { logs, emptyMonths }
}

/** El historial que le toca a un periodo según ese mes (ordinal) de la variante. */
async function planMonth(
  supabase: SupabaseClient,
  period: { variantId: string; month: number; periodStart: Date; periodEnd: Date; today: Date }
): Promise<PlannedLog[]> {
  const { data: map, error: mapErr } = await supabase
    .from('variant_series_map')
    .select('series_id, program_series!inner ( published )')
    .eq('program_variant_id', period.variantId)
    .eq('ordinal', period.month)
    .eq('program_series.published', true)
    .maybeSingle()
  if (mapErr) throw mapErr
  if (!map) return []

  const { data: dayRows, error: dayErr } = await supabase
    .from('program_days')
    .select('id, week_number, day_of_week')
    .eq('series_id', map.series_id)
    .eq('published', true)
  if (dayErr) throw dayErr
  if (!dayRows?.length) return []

  const { data: blocks, error: blkErr } = await supabase
    .from('program_day_blocks')
    .select('day_id, sort_order, content')
    .in('day_id', dayRows.map((d) => d.id))
    .eq('block_type', 'exercise_list')
    .order('sort_order')
  if (blkErr) throw blkErr

  const days: SeedDay[] = dayRows.map((d) => ({
    ...d,
    exercises: (blocks ?? [])
      .filter((b) => b.day_id === d.id)
      // keep: `content` es jsonb; la forma de exercise_list la valida content-validation.ts al guardar.
      .flatMap((b) => ((b.content as { exercises?: (SeedDay['exercises'][number] & { work_seconds?: number })[] }).exercises ?? []))
      // Por tiempo, `reps` es un resto de antes: sin él, el plan usa sus repeticiones por defecto.
      .map((e) => ({ id: e.id, name: e.name, sets: e.sets, reps: e.work_seconds != null ? '' : e.reps, metrics: e.metrics ?? [] })),
  }))

  return planHistory({ ...period, days })
}

/**
 * Rehace el historial de Paulina con el contenido de ahora, sin resembrar la demo.
 *
 * Reemplaza sus registros de los días YA PASADOS, del Mes 1 a su periodo vigente;
 * el de hoy se queda. Se escribe lo nuevo antes de quitar lo viejo, y si a algún
 * mes le falta contenido no se toca nada.
 */
export async function refreshHistory(supabase: SupabaseClient, today: Date): Promise<number> {
  const { data: profile, error: profileErr } = await supabase
    .from('profiles')
    .select('id')
    .eq('email', HISTORY_CLIENT)
    .maybeSingle()
  if (profileErr) throw profileErr
  if (!profile) throw new Error(`No existe ${HISTORY_CLIENT}. Corre primero el seed completo.`)

  const { data: sub, error: subErr } = await supabase
    .from('subscriptions')
    .select('id, program_variant_id, months_elapsed, current_period_start, current_period_end')
    .eq('profile_id', profile.id)
    .in('status', ACCESS_STATES)
    .maybeSingle()
  if (subErr) throw subErr
  if (!sub) throw new Error(`${HISTORY_CLIENT} no tiene una suscripción vigente.`)

  const periodStart = new Date(sub.current_period_start)
  const periodEnd = new Date(sub.current_period_end)
  const months: number = sub.months_elapsed
  const { logs, emptyMonths } = await planClientHistory(supabase, {
    variantId: sub.program_variant_id,
    months,
    periodStart,
    periodEnd,
    today,
  })
  if (emptyMonths.length || !logs.length) {
    throw new Error(`Sin entrenamientos publicados para días ya pasados: Mes ${emptyMonths.join(', Mes ')}. No se cambió nada.`)
  }

  const { data: written, error: writeErr } = await supabase
    .from('progress_logs')
    .upsert(
      logs.map((l) => ({ ...l, profile_id: profile.id, subscription_id: sub.id })),
      { onConflict: 'profile_id,program_day_id,log_date' }
    )
    .select('id')
  if (writeErr) throw writeErr

  const { error: staleErr } = await supabase
    .from('progress_logs')
    .delete()
    .eq('profile_id', profile.id)
    .gte('log_date', mexicoDay(monthPeriods({ periodStart, periodEnd, months })[0].periodStart))
    .lt('log_date', mexicoDay(today < periodEnd ? today : periodEnd))
    .not('id', 'in', `(${(written ?? []).map((w) => w.id).join(',')})`)
  if (staleErr) throw staleErr

  return logs.length
}
