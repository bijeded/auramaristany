/* 026 — Aura renombró las cinco variantes de CuarentaMás: la modalidad
   ("Esencial" / "Integral") sustituye al tiempo disponible ("Poco Tiempo" /
   "Tiempo Suficiente") y va antes del nivel.

   Sólo datos, sin cambios de esquema. Las variantes se buscan por su id fijo
   (002); nada más en la base las referencia por nombre ni por slug. El slug es
   la dirección del checkout, así que las cinco direcciones viejas dejan de
   existir, sin redirección: es una demo sin clientes reales.

   El nombre viejo también está escrito dentro de los títulos de los meses. Ahí
   se sustituye sólo el nombre, para respetar lo demás que Aura haya escrito.
   Repetir el archivo no cambia nada. */

begin;

update program_variants set name = 'CuarentaMás Esencial Principiante', slug = 'cuarenta-mas-esencial-principiante'
  where id = '00000000-0000-0000-0002-000000000001';
update program_variants set name = 'CuarentaMás Integral Principiante', slug = 'cuarenta-mas-integral-principiante'
  where id = '00000000-0000-0000-0002-000000000002';
update program_variants set name = 'CuarentaMás Esencial Intermedio', slug = 'cuarenta-mas-esencial-intermedio'
  where id = '00000000-0000-0000-0002-000000000003';
update program_variants set name = 'CuarentaMás Integral Intermedio', slug = 'cuarenta-mas-integral-intermedio'
  where id = '00000000-0000-0000-0002-000000000004';
update program_variants set name = 'CuarentaMás Integral Avanzado', slug = 'cuarenta-mas-integral-avanzado'
  where id = '00000000-0000-0000-0002-000000000005';

update program_series s
  set title = replace(s.title, r.old_name, r.new_name)
  from (values
    ('CuarentaMás Principiante Poco Tiempo', 'CuarentaMás Esencial Principiante'),
    ('CuarentaMás Principiante Tiempo Suficiente', 'CuarentaMás Integral Principiante'),
    ('CuarentaMás Intermedio Poco Tiempo', 'CuarentaMás Esencial Intermedio'),
    ('CuarentaMás Intermedio Tiempo Suficiente', 'CuarentaMás Integral Intermedio'),
    ('CuarentaMás Avanzado Tiempo Suficiente', 'CuarentaMás Integral Avanzado')
  ) as r(old_name, new_name)
  where position(r.old_name in s.title) > 0;

commit;
