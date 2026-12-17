import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const sendMock = vi.fn();
const batchMock = vi.fn();
let resendStub: { emails: { send: typeof sendMock }; batch: { send: typeof batchMock } } | null;

vi.mock("@/lib/email/client", () => ({
  getResend: () => resendStub,
  fromAddress: () => "onboarding@resend.dev",
  appUrl: () => "https://app.test",
}));

import { sendWelcomeEmail, sendNewMessageEmailBatch } from "@/lib/email/send";

beforeEach(() => {
  sendMock.mockReset();
  batchMock.mockReset();
  resendStub = { emails: { send: sendMock }, batch: { send: batchMock } };
});

afterEach(() => {
  vi.restoreAllMocks();
});

const spyOnErrorLog = () => vi.spyOn(console, "error").mockImplementation(() => {});

/** Todo lo que llegó al log, también lo que iría dentro de un objeto Error. */
const logged = (spy: ReturnType<typeof spyOnErrorLog>) =>
  spy.mock.calls
    .flat()
    .map((arg) => (arg instanceof Error ? `${arg.message} ${arg.stack}` : typeof arg === "string" ? arg : JSON.stringify(arg)))
    .join(" ");

// safeSend es el envoltorio común de todos los envíos individuales; se ejercita
// a través de sendWelcomeEmail, que sí tiene llamadores reales.
describe("safeSend (vía sendWelcomeEmail)", () => {
  it("devuelve ok:false sin lanzar cuando no hay cliente", async () => {
    resendStub = null;
    await expect(sendWelcomeEmail({ to: "a@x.com", name: "Ana" })).resolves.toEqual({
      ok: false,
      error: "email disabled",
    });
  });

  it("devuelve ok:false sin lanzar cuando el cliente arroja", async () => {
    sendMock.mockRejectedValueOnce(new Error("boom"));
    const res = await sendWelcomeEmail({ to: "a@x.com", name: "Ana" });
    expect(res.ok).toBe(false);
  });

  // Resend no lanza cuando rechaza un correo: devuelve `{ error }`. (D45)
  it("registra y devuelve el nombre y el mensaje cuando Resend rechaza el correo", async () => {
    // Arrange
    const spy = spyOnErrorLog();
    sendMock.mockResolvedValueOnce({
      data: null,
      error: { name: "invalid_api_key", message: "API key is invalid", statusCode: 401 },
    });

    // Act
    const res = await sendWelcomeEmail({ to: "ana@x.com", name: "Ana" });

    // Assert
    expect(res).toEqual({ ok: false, error: "invalid_api_key: API key is invalid" });
    expect(logged(spy)).toContain("invalid_api_key: API key is invalid");
  });

  it("no escribe la dirección aunque venga en el mensaje de Resend", async () => {
    const spy = spyOnErrorLog();
    sendMock.mockResolvedValueOnce({
      data: null,
      error: { name: "validation_error", message: "Invalid `to` field: ana@x.com", statusCode: 422 },
    });

    const res = await sendWelcomeEmail({ to: "ana@x.com", name: "Ana" });

    expect(logged(spy)).toContain("validation_error");
    expect(logged(spy)).not.toContain("ana@x.com");
    expect(res.error).not.toContain("ana@x.com");
  });

  it("no escribe la dirección cuando el cliente arroja", async () => {
    const spy = spyOnErrorLog();
    sendMock.mockRejectedValueOnce(new Error("no se pudo enviar a ana@x.com"));

    await sendWelcomeEmail({ to: "ana@x.com", name: "Ana" });

    expect(logged(spy)).toContain("no se pudo enviar a");
    expect(logged(spy)).not.toContain("ana@x.com");
  });

  it("no registra nada cuando el correo sale bien", async () => {
    const spy = spyOnErrorLog();
    sendMock.mockResolvedValueOnce({ data: { id: "1" }, error: null });

    await expect(sendWelcomeEmail({ to: "ana@x.com", name: "Ana" })).resolves.toEqual({ ok: true });
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("sendNewMessageEmailBatch", () => {
  const recipient = (i: number) => ({
    email: `c${i}@x.com`,
    subject: "Asunto",
    body: `Hola cliente ${i}`,
  });

  it("trocea en lotes de 100 y no lanza si el batch falla", async () => {
    batchMock.mockRejectedValue(new Error("rate"));
    const recipients = Array.from({ length: 150 }, (_, i) => recipient(i));
    await expect(sendNewMessageEmailBatch(recipients)).resolves.toBeUndefined();
    expect(batchMock).toHaveBeenCalledTimes(2);
    expect(batchMock.mock.calls[0][0]).toHaveLength(100);
    expect(batchMock.mock.calls[1][0]).toHaveLength(50);
  });

  it("registra el lote que Resend rechaza, sin direcciones, y sigue con el siguiente", async () => {
    // Arrange
    const spy = spyOnErrorLog();
    batchMock
      .mockResolvedValueOnce({
        data: null,
        error: { name: "validation_error", message: "Invalid `to` field: c7@x.com", statusCode: 422 },
      })
      .mockResolvedValueOnce({ data: { data: [] }, error: null });

    // Act
    await sendNewMessageEmailBatch(Array.from({ length: 150 }, (_, i) => recipient(i)));

    // Assert
    expect(batchMock).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(logged(spy)).toContain("validation_error: Invalid `to` field");
    expect(logged(spy)).not.toContain("c7@x.com");
  });

  it("no hace nada si no hay cliente", async () => {
    resendStub = null;
    await expect(sendNewMessageEmailBatch([recipient(0)])).resolves.toBeUndefined();
    expect(batchMock).not.toHaveBeenCalled();
  });

  it("no hace nada con una lista vacía", async () => {
    await expect(sendNewMessageEmailBatch([])).resolves.toBeUndefined();
    expect(batchMock).not.toHaveBeenCalled();
  });

  it("incluye el asunto y el cuerpo del mensaje en el HTML", async () => {
    // Arrange
    batchMock.mockResolvedValue({ data: null, error: null });

    // Act
    await sendNewMessageEmailBatch([
      { email: "a@x.com", subject: "Mi Asunto", body: "Nos vemos el martes" },
    ]);

    // Assert
    const html = batchMock.mock.calls[0][0][0].html;
    expect(html).toContain("Mi Asunto");
    expect(html).toContain("Nos vemos el martes");
  });

  it("renderiza un HTML propio por destinataria (permite personalizar el cuerpo)", async () => {
    // Arrange — el cuerpo de A4 lleva {nombre} ya sustituido, distinto por clienta.
    batchMock.mockResolvedValue({ data: null, error: null });

    // Act
    await sendNewMessageEmailBatch([
      { email: "ana@x.com", subject: "Asunto", body: "Hola Ana" },
      { email: "bea@x.com", subject: "Asunto", body: "Hola Bea" },
    ]);

    // Assert
    const chunk = batchMock.mock.calls[0][0];
    expect(chunk).toHaveLength(2);
    expect(chunk[0].to).toBe("ana@x.com");
    expect(chunk[0].html).toContain("Hola Ana");
    expect(chunk[0].html).not.toContain("Hola Bea");
    expect(chunk[1].to).toBe("bea@x.com");
    expect(chunk[1].html).toContain("Hola Bea");
  });
});

// ---------------------------------------------------------------------------
// A4 — invariante de escape del cuerpo
// ---------------------------------------------------------------------------

describe("cuerpo del email: escape", () => {
  it("escapa el HTML del cuerpo en vez de interpretarlo", async () => {
    // `sanitizePlainTextBody` decodifica entidades al guardar, así que el cuerpo
    // almacenado PUEDE tener forma de HTML. El único motivo por el que eso es
    // seguro es que este sink escapa. Si alguien cambia la plantilla a
    // `dangerouslySetInnerHTML`, esta prueba lo detiene.
    await sendNewMessageEmailBatch([
      {
        email: "c@x.com",
        subject: "asunto",
        body: '<img src=x onerror=alert(1)>Fuerza & salud',
      },
    ]);

    const html: string = batchMock.mock.calls[0][0][0].html;
    // El payload llega entero, pero escapado: es texto inerte, no un tag.
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("Fuerza &amp; salud");
  });

  it("preserva los saltos de línea con white-space: pre-line", async () => {
    await sendNewMessageEmailBatch([
      { email: "c@x.com", subject: "asunto", body: "uno\n\ndos" },
    ]);

    const html: string = batchMock.mock.calls[0][0][0].html;
    expect(html).toMatch(/white-space:\s*pre-line/);
  });
});
