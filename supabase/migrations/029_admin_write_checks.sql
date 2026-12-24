/* 029 — `with check` explícito en las cuatro políticas de escritura de admin
   que quedaban sin él (D36, regla 3), todas de 001.

   Sin `with check`, Postgres usa el `using`, que aquí es la misma condición:
   nadie gana ni pierde acceso. Se declara para que aflojar un día la lectura
   no cambie, sin avisar, quién puede escribir.

   Con `alter policy`, como en 022: no toca el `using` ni deja la tabla un
   instante sin política. Repetir el archivo no cambia nada. */

begin;

alter policy "profiles_admin_insert_update_delete" on profiles with check (is_admin());
alter policy "invoices_admin_write" on invoices with check (is_admin());
alter policy "subscription_events_admin_only" on subscription_events with check (is_admin());
alter policy "message_recipients_admin_write" on message_recipients with check (is_admin());

commit;
