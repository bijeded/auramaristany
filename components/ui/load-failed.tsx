/** Lo que ocupa el lugar de una parte que no se descargó. Sin esto, `next/dynamic` tira la página entera. */
export const loadFailed = (message: string) =>
  function LoadFailed() {
    return (
      <p className="font-body" style={{ padding: "24px 10px", textAlign: "center", fontSize: 13, color: "var(--gris-texto)" }}>
        {message}
      </p>
    );
  };
