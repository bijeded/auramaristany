import { describe, it, expect } from "vitest";
import {
  subscriptionGrantsAccess,
  subscriptionIsGraduated,
  derivePortalTier,
  ACCESS_STATES,
  GRADUATED_STATES,
  PORTAL_SHELL_STATES,
} from "@/lib/content/subscription-access";

describe("subscriptionGrantsAccess", () => {
  it.each(["active", "trialing", "past_due"])("concede acceso a %s", (s) => {
    expect(subscriptionGrantsAccess(s)).toBe(true);
  });
  it.each(["canceled", "unpaid", "incomplete", "incomplete_expired", "paused", "desconocido"])(
    "niega acceso a %s",
    (s) => {
      expect(subscriptionGrantsAccess(s)).toBe(false);
    }
  );
  it("ACCESS_STATES es la fuente de verdad", () => {
    expect([...ACCESS_STATES]).toEqual(["active", "trialing", "past_due"]);
  });

  // Todo camino que sirve contenido pasa por aquí: `completed` en ACCESS_STATES daría contenido a quien ya no paga.
  it("niega acceso a completed: terminar el programa no da contenido nuevo", () => {
    expect(subscriptionGrantsAccess("completed")).toBe(false);
  });
});

// La frontera es el conjunto: sus lectores lo usan en SQL con `.in(...)`.
describe("PORTAL_SHELL_STATES", () => {
  it("es ACCESS_STATES + los graduados", () => {
    expect([...PORTAL_SHELL_STATES]).toEqual([...ACCESS_STATES, ...GRADUATED_STATES]);
  });
  it("incluye completed: quien terminó entra al portal, sus datos son suyos", () => {
    expect([...PORTAL_SHELL_STATES]).toContain("completed");
  });
  it.each(["canceled", "unpaid"])("deja fuera a %s", (s) => {
    expect([...PORTAL_SHELL_STATES]).not.toContain(s);
  });
});

describe("subscriptionIsGraduated", () => {
  it("sólo completed está graduada", () => {
    expect(subscriptionIsGraduated("completed")).toBe(true);
  });
  it.each(["active", "trialing", "past_due", "canceled", "unpaid"])("no lo está: %s", (s) => {
    expect(subscriptionIsGraduated(s)).toBe(false);
  });
});

describe("derivePortalTier", () => {
  it("sin suscripciones no hay nivel", () => {
    expect(derivePortalTier([])).toBe("none");
  });
  it("una suscripción que paga da el nivel completo", () => {
    expect(derivePortalTier(["active"])).toBe("paying");
  });
  it("sólo una terminada da el nivel graduado", () => {
    expect(derivePortalTier(["completed"])).toBe("graduated");
  });
  it("cancelada o impaga no da nada", () => {
    expect(derivePortalTier(["canceled", "unpaid"])).toBe("none");
  });

  // Terminó CuarentaMás y compró Extra: conviven dos filas y pagar gana.
  it("pagar gana a haber terminado, en cualquier orden", () => {
    expect(derivePortalTier(["completed", "active"])).toBe("paying");
    expect(derivePortalTier(["active", "completed"])).toBe("paying");
  });
  it("una terminada junto a una cancelada sigue siendo graduada", () => {
    expect(derivePortalTier(["canceled", "completed"])).toBe("graduated");
  });
});
