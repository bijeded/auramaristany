# Proposal

## Why

Pages wait on database calls made one after another, and the browser downloads code and fonts it does not need yet. The worst case grows with use: Historial and the admin client detail make one call per progress photo, and a client can have 250.

Sequential steps were counted on 23 December 2026 with a production build against a stand-in Supabase that takes 100 ms per call. The last column is an estimate, to be measured again after the change.

| Page | Steps now | Estimated after |
|---|---|---|
| Hoy (workout) | 11 | 7 |
| Agendar llamada | 11 | 7 |
| Historial, 10 photos | 18 | 6 |
| Perfil | 8 | 5 |
| Admin client detail, 10 photos | 24 | 7 |

Signed-in pages were not timed on the live demo, so the saving in seconds is unknown.

## What Changes

1. **Photo links are signed in one call per page**, in Historial and in the admin client detail.
2. **Independent reads run at the same time** in Hoy, the activity page, Agendar llamada, Historial, Perfil, and the admin client detail, content, content runway and sent messages screens.
3. **The route gate reads the profile and the subscriptions at the same time.** Who can reach which route does not change.
4. **Fonts are served from the app's own domain.** Today the stylesheet loads them from Google, which delayed the first paint of the live sign-in page by about 185 ms (one sample). Same families and weights.
5. **Heavy code downloads only when it is needed** (compressed sizes):
   - Supabase client, 62 KB: on Perfil and every admin page it serves only the sign-out button.
   - Charts, 95 KB: Historial and the dashboard.
   - Text editor, 129 KB: the day and pillar editors.
6. **Photo grids load photos as they come into view.** A photo link lasts 10 minutes, so a photo reached later would no longer load. The page renews expired links by itself. This also fixes a case that exists today: opening Fotos more than 10 minutes after the page loaded.

**Non-goals**
- No loading skeletons, and no other change to what people see.
- No caching of data between requests. Every page still reads current data.
- The sign-in check stays as it is: `getUser()` on the server, in the gate and in the page.
- No database change: no migration, index, or RLS edit.
- No thumbnails, no `next/image`, and no change to the 10-minute life of photo links.
- No CSP change. The Google Fonts entries become unused; L8 removes them with the rest of its CSP work.
- `zod` (29 KB) stays in the day and pillar editors, because they validate before saving.

**Sensitive surface: yes, auth and service role.** `proxy.ts` is the route gate, and the admin client detail signs photo links with the service role. `/security-review` is required before the PR. **Fan-out: none.** No money figure is added or changed.

**Silent-defect surface: yes.** Perfil and the client detail read cancellation state, and this change reorders those reads. `/code-review` is required before the PR.

**Review rules touched:** 2 and 3 (identity and admin checks still come first), 9 (existing embeds keep their disambiguation), 12 (the `published` filters stay), 13 (`deriveCancellationState` receives the same fields), 15 (access still comes from `subscription-access.ts`), 19 (the matcher stays an inline literal), 20 (ADR 0005 names the chart files).

## Capabilities

### New Capabilities

- `progress-photo-viewing`: how progress photos load for the client and for Aura, including after their links expire.

### Modified Capabilities

_None._ The other five items change how fast pages arrive, not what they do.

## Impact

- **Server reads:** `lib/content/queries.ts`, `lib/content/history.ts`, `lib/portal/account-queries.ts`, `lib/admin/queries.ts`, `lib/admin/clients-queries.ts`, `lib/admin/content-runway-queries.ts`, and the portal and admin pages that call them.
- **Gate:** `proxy.ts`.
- **Browser code:** `LogoutButton`, `PerformanceChart`, `RevenueBarChart`, `BlockListEditor`, `PhotosTab`, `ClientPhotosTab`.
- **Fonts:** `app/layout.tsx` and `app/globals.css`. The build now downloads the fonts from Google, so it needs network access to it.
- **Dependencies:** none added.
