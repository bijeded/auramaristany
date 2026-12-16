/**
 * history-seed.ts — Plan puro del historial sembrado de un cliente (sin DB).
 *
 * Cada fecha pasada del periodo se resuelve a la MISMA celda que el portal le
 * habría mostrado ese día (`getCurrentDayKey`, regla 17): no se reimplementa la
 * aritmética de semanas. El contenido sale de los bloques `exercise_list` que
 * `seed-demo.ts` lee del catálogo, así que las ediciones de Aura llegan solas.
 *
 * Determinista: el mismo periodo produce siempre el mismo historial.
 */

import { addDays, mexicoDay, type CalendarDay } from '../lib/calendar-day'
import { getCurrentDayKey } from '../lib/content/access'
import type { ExercisesDone, SeriesEntry } from '../lib/content/history-helpers'

export interface SeedExercise {
  id: string
  sets: number
  reps: string
  metrics: string[]
}

export interface SeedDay {
  id: string
  week_number: number
  day_of_week: string
  exercises: SeedExercise[]
}

export interface PlannedLog {
  program_day_id: string
  log_date: string // YYYY-MM-DD
  completed: boolean
  exercises_done: ExercisesDone
}

/**
 * Ancla de las fechas sembradas: el día de hoy en México, a mediodía UTC.
 *
 * Son las 06:00 en México, la misma fecha en los dos calendarios, así que la
 * aritmética en UTC del seed y el portal coinciden. A medianoche UTC, cada
 * periodo empezaría para el portal el día anterior (ADR 0007).
 */
export function seedAnchor(now: Date): Date {
  return new Date(`${mexicoDay(now)}T12:00:00.000Z`)
}

export type SeedMode = 'full' | 'dry-run' | 'history-only'

/**
 * Qué corre el seed según sus argumentos. Rechaza lo que no conoce: el modo por
 * defecto borra y recrea la demo entera, así que un error de dedo en
 * `--history-only` no puede caer en él.
 */
export function seedMode(args: string[]): SeedMode {
  if (args.length === 0) return 'full'
  if (args.length === 1 && args[0] === '--dry-run') return 'dry-run'
  if (args.length === 1 && args[0] === '--history-only') return 'history-only'
  throw new Error(`Argumentos no reconocidos: ${args.join(' ')}. Usa --dry-run, --history-only o ninguno.`)
}

/** Hash estable de un id → entero pequeño, para variar pesos base sin azar. */
function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

/** Valor de una métrica en la semana `week`; nunca baja de una semana a otra. */
function metricValue(metric: string, exercise: SeedExercise, week: number): number {
  const step = week - 1
  if (metric === 'reps_done') {
    const base = parseInt(exercise.reps, 10)
    return (Number.isFinite(base) && base > 0 ? base : 10) + step
  }
  if (metric === 'weight_kg') return 4 + (hash(exercise.id) % 5) + step * 0.5
  return 10 + step
}

function logExercise(exercise: SeedExercise, week: number) {
  const sets = Math.max(1, exercise.sets || 1)
  const series: SeriesEntry[] = Array.from({ length: sets }, () =>
    Object.fromEntries(exercise.metrics.map((m) => [m, metricValue(m, exercise, week)]))
  )
  return { completed: true, series }
}

/** Posiciones fijas (proporcionales) dentro de una lista, sin repetir. */
function pick(length: number, fractions: number[], taken: Set<number>): Set<number> {
  const out = new Set<number>()
  for (const f of fractions) {
    let i = Math.min(length - 1, Math.floor(length * f))
    while (i < length && (taken.has(i) || out.has(i))) i++
    if (i < length) out.add(i)
  }
  return out
}

export function planHistory({
  periodStart,
  periodEnd,
  today,
  days,
}: {
  periodStart: Date
  /** Un periodo sembrado no se renueva solo: pasado su fin ya no hay días suyos. */
  periodEnd?: Date
  today: Date
  days: SeedDay[]
}): PlannedLog[] {
  const end = mexicoDay(periodEnd && periodEnd < today ? periodEnd : today)
  const cells = new Map(days.map((d) => [`${d.week_number}:${d.day_of_week}`, d]))

  const loggable: { date: CalendarDay; day: SeedDay; week: number }[] = []
  for (let date = mexicoDay(periodStart); date < end; date = addDays(date, 1)) {
    const key = getCurrentDayKey(periodStart.toISOString(), date)
    if (key.day_of_week === 'domingo') continue // Descanso Activo: nunca se registra.
    const day = cells.get(`${key.week_number}:${key.day_of_week}`)
    if (!day || day.exercises.length === 0) continue
    loggable.push({ date, day, week: key.week_number })
  }

  // 2–3 días saltados; 1–2 parciales, sólo en días con más de un ejercicio
  // (un parcial omite el último ejercicio, así no baja ninguna serie).
  const skipped = pick(loggable.length, loggable.length >= 10 ? [0.3, 0.6, 0.9] : [0.4, 0.8], new Set())
  const multi = new Set(loggable.map((l, i) => (l.day.exercises.length > 1 ? -1 : i)).filter((i) => i >= 0))
  const partial = pick(loggable.length, [0.2, 0.7], new Set([...Array.from(skipped), ...Array.from(multi)]))

  return loggable.flatMap(({ date, day, week }, i) => {
    if (skipped.has(i)) return []
    const isPartial = partial.has(i)
    const exercises = isPartial ? day.exercises.slice(0, -1) : day.exercises
    return [{
      program_day_id: day.id,
      log_date: date,
      completed: !isPartial,
      exercises_done: Object.fromEntries(exercises.map((e) => [e.id, logExercise(e, week)])),
    }]
  })
}
