interface TextBlockContent {
  html: string;
}

export function TextBlock({ content }: { content: TextBlockContent }) {
  return (
    <div
      className="prose max-w-none mb-6 portal-richtext"
      style={{ fontFamily: "var(--font-body)", color: "var(--negro)" }}
      dangerouslySetInnerHTML={{ __html: content.html }}
    />
  );
}
// `.portal-richtext mark` es transparente en globals.css: un <mark> sin color no se pinta amarillo.
