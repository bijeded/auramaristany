import * as React from "react";
import { Text } from "@react-email/components";
import { Layout } from "./Layout";

export function NewMessageEmail({
  subject,
  body,
  portalUrl,
}: {
  subject: string;
  body: string;
  portalUrl: string;
}) {
  return (
    <Layout heading="Tienes un nuevo mensaje de Aura" cta={{ href: portalUrl, label: "Ver mensaje" }}>
      <Text style={{ fontWeight: 600, color: "#1a1a1a", overflowWrap: "break-word", wordWrap: "break-word" }}>{subject}</Text>
      {/* Texto plano escapado por React: nunca dangerouslySetInnerHTML (regla 18). `pre-line` conserva los párrafos. */}
      {/* `wordWrap`: alias que entienden Outlook y Windows Mail. */}
      <Text style={{ whiteSpace: "pre-line", overflowWrap: "break-word", wordWrap: "break-word" }}>{body}</Text>
    </Layout>
  );
}
