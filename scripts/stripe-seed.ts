/**
 * Lógica pura del respaldo en Stripe de `seed-demo.ts`: unos pocos clientes con suscripción real
 * en modo test, para probar cancelar y reactivar. El resto lleva ids sintéticos (`sub_seed_NNN`).
 */

export type SeedFlow = 'cancel' | 'reactivate'

/** Única lista de clientes respaldados en Stripe. `cancel` → escenario `active`; `reactivate` → `grace`. */
export const STRIPE_BACKED: Readonly<Record<string, SeedFlow>> = {
  'gaby.torres@test.aura.mx': 'cancel',
  'paty.reyes@test.aura.mx': 'cancel',
  'adri.ortega@test.aura.mx': 'reactivate',
}

/** Metadata con la que el seed marca sus objetos, para poder borrarlos al resembrar. */
export const SEED_METADATA = { seed: 'demo' } as const

export function isSeedCustomer(customer: { metadata?: Record<string, string> | null }): boolean {
  return customer.metadata?.seed === SEED_METADATA.seed
}

export type StripeSeedParams = {
  /** `backdate_start_date`: el periodo vigente empieza donde el seed lo calcula. */
  backdateStartDate: number
  /** `billing_cycle_anchor`: el primer cobro es al final del periodo, no hoy. */
  billingCycleAnchor: number
  cancelAtPeriodEnd: boolean
  flow: SeedFlow
}

const toUnix = (d: Date) => Math.floor(d.getTime() / 1000)

/**
 * Parámetros de creación, o `null` si el cliente lleva ids sintéticos. `proration_behavior: 'none'`:
 * sembrar no cobra. Lanza si el periodo no empieza antes de hoy (regla 17).
 */
export function stripeSeedParams(input: {
  email: string
  periodStart: Date
  periodEnd: Date
  today: Date
}): StripeSeedParams | null {
  const flow = STRIPE_BACKED[input.email]
  if (!flow) return null
  if (input.periodStart.getTime() >= input.today.getTime()) {
    throw new Error(`El periodo de ${input.email} debe empezar antes de hoy`)
  }
  return {
    backdateStartDate: toUnix(input.periodStart),
    billingCycleAnchor: toUnix(input.periodEnd),
    cancelAtPeriodEnd: flow === 'reactivate',
    flow,
  }
}
