/* ============================================================
   025 — Quita la unicidad por día de programa (ver 024)

   ⚠ Aplicar SÓLO cuando el código que hace upsert sobre
   (profile_id, program_day_id, log_date) ya esté en producción. El código
   anterior nombra esta restricción como destino del upsert: quitarla antes
   hace fallar todos los guardados.

   ⚠ No tiene vuelta atrás: en cuanto un cliente registre un día repetido,
   esta restricción ya no se puede volver a crear.
   ============================================================ */

alter table progress_logs
  drop constraint progress_logs_profile_id_program_day_id_key;
