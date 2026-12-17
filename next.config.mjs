/** @type {import('next').NextConfig} */

// Content-Security-Policy. `'unsafe-inline'` sigue en script-src/style-src (scripts de hidratación
// y estilos inline); la CSP con nonce está pendiente para el lanzamiento (L8).
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://assets.calendly.com https://js.stripe.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://assets.calendly.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://img.youtube.com https://*.supabase.co https://*.calendly.com",
  "frame-src https://calendly.com https://*.calendly.com https://www.youtube.com https://js.stripe.com https://hooks.stripe.com",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.calendly.com https://api.stripe.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig = {
  // CLAUDE.md es el único archivo de instrucciones: sin esto, `next dev` crea un AGENTS.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Volver a una pestaña visitada hace menos de 30 s no la pide otra vez (Next 16 lo bajó a 0).
    staleTimes: { dynamic: 30 },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
