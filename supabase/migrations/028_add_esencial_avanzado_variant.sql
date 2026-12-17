/* 028 — CuarentaMás Esencial Avanzado, la sexta variante de CuarentaMás.

   Sólo datos, sin cambios de esquema. Nace CERRADA a la venta
   (is_active = false): su checkout da "no encontrada" hasta que sus seis meses
   tengan contenido. Abrirla es una actualización aparte, a mano, cuando el
   contenido esté publicado.

   stripe_price_id es un marcador, como en 002: el id real depende del modo de
   Stripe (prueba o producción) y se escribe después.

   on conflict do nothing: repetir el archivo no debe pisar el precio real ni
   volver a cerrar una variante que ya se abrió. */

insert into program_variants
  (id, program_id, slug, name, level, time_availability, stripe_price_id, price_mxn, is_active)
values
  ('00000000-0000-0000-0002-000000000011', '00000000-0000-0000-0001-000000000001',
   'cuarenta-mas-esencial-avanzado', 'CuarentaMás Esencial Avanzado',
   'avanzado', 'poco_tiempo', 'price_placeholder_11', 999.00, false)
on conflict (id) do nothing;
