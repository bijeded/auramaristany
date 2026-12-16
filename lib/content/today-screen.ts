// Qué enseña "Hoy". La única decisión de qué tiene contenido, en qué orden y con
// qué nombre: las páginas y los enlaces la consultan, no la repiten.
import type { TodayContent } from "./queries";
import type { PillarWithBlocks } from "./pillars";
import { PILLARS, programHasPillars } from "./pillar-list";

export const TODAY_PATH = "/portal/today";
export const ACTIVITY_PATH = `${TODAY_PATH}/actividad`;
const pillarPath = (pillarKey: string) => `${TODAY_PATH}/pilares/${pillarKey}`;

/** El mismo texto en "Hoy" y en "Semana". Nunca "descanso": ése se escribe como contenido. */
export const NO_ACTIVITIES_LABEL = "Sin actividades";
const ACTIVITY_LABEL = "Actividad física del día";

export interface TodayButton {
  href: string;
  label: string;
  isActivity: boolean;
}

export type TodayScreen =
  | { kind: "workout"; content: TodayContent }
  | { kind: "buttons"; buttons: TodayButton[] }
  | { kind: "empty" };

/** Un día publicado pero sin bloques no es una actividad. */
export function hasActivity(content: TodayContent | null): content is TodayContent {
  return !!content && content.blocks.length > 0;
}

/** Los pilares con contenido, en el orden del admin. Una clave desconocida va al final. */
export function activePillars(pillars: PillarWithBlocks[]): PillarWithBlocks[] {
  const position = (key: string) => {
    const index = PILLARS.findIndex((p) => p.key === key);
    return index === -1 ? PILLARS.length : index;
  };
  return pillars
    .filter((p) => p.blocks.length > 0)
    .sort((a, b) => position(a.pillar_key) - position(b.pillar_key));
}

export function resolveTodayScreen({
  programSlug,
  content,
  pillars,
}: {
  programSlug: string;
  content: TodayContent | null;
  pillars: PillarWithBlocks[];
}): TodayScreen {
  if (!programHasPillars(programSlug)) {
    return hasActivity(content) ? { kind: "workout", content } : { kind: "empty" };
  }

  const buttons: TodayButton[] = activePillars(pillars).map((p) => ({
    href: pillarPath(p.pillar_key),
    label: p.title,
    isActivity: false,
  }));
  if (hasActivity(content)) {
    buttons.unshift({ href: ACTIVITY_PATH, label: ACTIVITY_LABEL, isActivity: true });
  }
  return buttons.length > 0 ? { kind: "buttons", buttons } : { kind: "empty" };
}
