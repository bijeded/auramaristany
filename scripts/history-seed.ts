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
  name: string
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
  notes: string | null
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

/** Suma meses en UTC sin desbordar de mes (31 ene + 1 mes = 28/29 feb). */
export function addMonths(date: Date, n: number): Date {
  const d = new Date(date.getTime())
  const day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + n)
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(day, lastDay))
  return d
}

/** Los periodos de cada mes del programa, del Mes 1 al vigente, contando hacia atrás. */
export function monthPeriods({ periodStart, periodEnd, months }: { periodStart: Date; periodEnd: Date; months: number }) {
  const start = (month: number) => addMonths(periodStart, month - months)
  return Array.from({ length: months }, (_, i) => ({
    month: i + 1,
    periodStart: start(i + 1),
    periodEnd: i + 1 === months ? periodEnd : start(i + 2),
  }))
}

/**
 * Kilos por semana (1–4) de los ejercicios de CuarentaMás Integral Avanzado, Mes
 * 1 y 2. `null`: con el peso del cuerpo o con banda, sólo lleva repeticiones. Si
 * Aura cambia un nombre, ese ejercicio usa el peso genérico de `weightFor`.
 */
const WEEKLY_KG: Record<string, [number, number, number, number] | null> = {
  'Superset Sentadilla Lateral Izquierda + Sentadilla Lateral Derecha': [6, 6, 7, 8],
  'Buenos Días': [8, 8, 10, 10],
  'Desplante Estático al Frente con 2 Mancuernas': [6, 6, 7, 8],
  'Almejas con Banda & Hold': null,
  'Cierre: Puente de Glúteos con Mancuerna y Banda de Resistencia': [12, 12, 14, 16],
  'Push Up Tradicional': null,
  'Martillos Intercalados': [4, 4, 5, 5],
  'Elevación Copa a 2 Manos en Silla': [5, 5, 6, 6],
  'Remo Agarre Prono': [7, 7, 8, 9],
  'Sentadilla Búlgara Contralateral': [7, 7, 8, 9],
  'Peso Muerto Compás': [9, 9, 10, 12],
  'Sentadilla Tradicional con Mancuernas y Banda': [10, 10, 12, 12],
  'Elevación Unilateral de Cadera con Pie Elevado': null,
  'Hip Thrust con Banda y Mancuerna': [16, 16, 18, 20],
  'Combo Vuelta al Mundo de Pie a Press Militar': [3, 3, 3, 4],
  'Patadas Tríceps': [3, 3, 4, 4],
  'Concentrado Bíceps': [5, 5, 6, 6],
  'Press de Pecho en Piso': [7, 7, 8, 8],
}

/**
 * Notas del día. Cada una va en el primer registro completo de su semana que
 * tenga ese ejercicio: por posición, caería en un día de otro músculo según el
 * día de la semana en que se corra el seed.
 */
const NOTES = [
  { month: 1, week: 1, exercise: 'Desplante Estático al Frente con 2 Mancuernas', text: 'Primera semana del programa. Me costó el equilibrio en el desplante, pero lo terminé.' },
  { month: 1, week: 2, exercise: 'Almejas con Banda & Hold', text: 'Hoy me sentí con más energía. Las almejas con banda queman muchísimo.' },
  { month: 1, week: 3, exercise: 'Buenos Días', text: 'Subí el peso en buenos días y cuidé mucho la espalda.' },
  { month: 1, week: 4, exercise: 'Push Up Tradicional', text: 'Las lagartijas ya me salen mejor que el primer día.' },
  { month: 2, week: 1, exercise: 'Sentadilla Búlgara Contralateral', text: 'Empecé el Mes 2. La sentadilla búlgara es todo un reto.' },
  { month: 2, week: 2, exercise: 'Press de Pecho en Piso', text: 'Dormí poco, así que fui más despacio. Aun así lo completé.' },
  { month: 2, week: 3, exercise: 'Hip Thrust con Banda y Mancuerna', text: 'Hoy le puse más peso al hip thrust y me sentí muy fuerte.' },
]

/** Hash estable de un id → entero pequeño, para variar pesos base sin azar. */
function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

function weightFor(exercise: SeedExercise, week: number): number | null {
  const weekly = WEEKLY_KG[exercise.name]
  if (weekly !== undefined) return weekly && weekly[week - 1]
  return 4 + (hash(exercise.id) % 5) + (week - 1) * 0.5
}

/**
 * Repeticiones de una serie dentro de lo indicado ("10 a 12"): la primera llega
 * al tope y la última baja, un poco menos en la segunda sesión de la semana. La
 * progresión semanal ya viene en `reps`, que cada semana trae sus números.
 */
function repsFor(exercise: SeedExercise, set: number, sets: number, secondSession: boolean): number {
  const [low = 10, high = low] = (exercise.reps.match(/\d+/g) ?? []).map(Number)
  if (set === 0) return high
  return set === sets - 1 && !secondSession ? low : Math.min(high, low + 1)
}

function logExercise(exercise: SeedExercise, week: number, secondSession: boolean) {
  const sets = Math.max(1, exercise.sets || 1)
  const value = (metric: string, set: number) => {
    if (metric === 'reps_done') return repsFor(exercise, set, sets, secondSession)
    if (metric === 'weight_kg') return weightFor(exercise, week)
    return 10 + week - 1
  }
  const series: SeriesEntry[] = Array.from({ length: sets }, (_, set) =>
    Object.fromEntries(exercise.metrics.map((m) => [m, value(m, set)]))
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
  month = 1,
}: {
  periodStart: Date
  /** Un periodo sembrado no se renueva solo: pasado su fin ya no hay días suyos. */
  periodEnd?: Date
  today: Date
  days: SeedDay[]
  /** Mes del programa (1, 2…): decide qué notas le tocan. */
  month?: number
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

  const pendingNotes = NOTES.filter((n) => n.month === month)
  const takeNote = (week: number, exercises: SeedExercise[]): string | null => {
    const i = pendingNotes.findIndex((n) => n.week === week && exercises.some((e) => e.name === n.exercise))
    return i < 0 ? null : pendingNotes.splice(i, 1)[0].text
  }

  return loggable.flatMap(({ date, day, week }, i) => {
    if (skipped.has(i)) return []
    const isPartial = partial.has(i)
    const exercises = isPartial ? day.exercises.slice(0, -1) : day.exercises
    const secondSession = day.day_of_week === 'jueves' || day.day_of_week === 'viernes'
    return [{
      program_day_id: day.id,
      log_date: date,
      completed: !isPartial,
      exercises_done: Object.fromEntries(exercises.map((e) => [e.id, logExercise(e, week, secondSession)])),
      notes: isPartial ? null : takeNote(week, exercises),
    }]
  })
}
