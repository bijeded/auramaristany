import sanitizeHtml from "sanitize-html";
import { decodePlainText } from "./plain-text";

// Formas seguras y ancladas (no cuelan `url()`, `expression()`, `var()`). El navegador serializa
// el hex como `rgb()`, así que pasan las dos.
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const SAFE_COLOR = [
  HEX_COLOR,
  /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i,
];
// El highlight de Tiptap emite `color: inherit`.
const SAFE_TEXT_COLOR = [...SAFE_COLOR, /^inherit$/];

// Texto plano corto, sin tags ni atributos, ya recortado.
export function sanitizePlainText(input: string): string {
  return sanitizeHtml(input, { allowedTags: [], allowedAttributes: {} }).trim();
}

// Texto plano que se guarda y se vuelve a mostrar como texto: deshace el escape una vez
// (`decodePlainText`), porque React escapa al pintar (regla 18).
// ⚠ Una columna saneada así nunca llega a `dangerouslySetInnerHTML` ni al HTML crudo de un correo.
export function sanitizePlainTextBody(input: string): string {
  return decodePlainText(sanitizePlainText(input));
}

// Whitelist conservadora para la salida de Tiptap.
export function sanitizeRichText(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "br", "strong", "em", "u", "s", "code", "pre", "blockquote",
      "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "a",
      "span", "mark",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      span: ["style"],
      mark: ["style", "data-color"],
    },
    allowedStyles: {
      span: { color: SAFE_COLOR },
      mark: { "background-color": SAFE_COLOR, color: SAFE_TEXT_COLOR },
    },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: {
      // `data-color` sólo hex, como `style`.
      mark: (tagName, attribs) => {
        if (attribs["data-color"] && !HEX_COLOR.test(attribs["data-color"])) {
          const rest = { ...attribs };
          delete rest["data-color"];
          return { tagName, attribs: rest };
        }
        return { tagName, attribs };
      },
    },
  });
}
