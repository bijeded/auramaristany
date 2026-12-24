/**
 * Aviso a página completa o dentro del portal y del admin. Sin código de cliente: el `not-found` raíz
 * viaja con todas las páginas.
 */
export function StatusMessage({
  title,
  text,
  fullScreen = false,
  children,
}: {
  title: string;
  text: string;
  /** Con fondo y el nombre AURA, donde no hay menú. */
  fullScreen?: boolean;
  children: React.ReactNode;
}) {
  const card = (
    <div
      className="rounded-xl bg-white p-8 text-center w-full max-w-sm"
      style={{ boxShadow: "var(--shadow-card)" }}
    >
      <h1 className="font-head text-2xl font-semibold mb-3">{title}</h1>
      <p className="text-sm leading-relaxed mb-6" style={{ color: "var(--gris-texto)" }}>
        {text}
      </p>
      <div className="flex flex-col gap-3">{children}</div>
    </div>
  );

  if (!fullScreen) return <div className="flex justify-center px-6 py-12">{card}</div>;

  return (
    <main
      className="min-h-screen flex flex-col items-center justify-center p-6"
      style={{ background: "var(--rosa-soft)" }}
    >
      <span
        className="font-head text-2xl font-semibold uppercase mb-8"
        style={{ color: "var(--negro)", letterSpacing: "0.2em" }}
      >
        AURA
      </span>
      {card}
    </main>
  );
}
