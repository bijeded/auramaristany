/* ============================================================
   024 — Un registro de entrenamiento por cliente, día de programa Y FECHA

   `unique(profile_id, program_day_id)` (001) deja un solo registro por día de
   programa para siempre. Pero el mismo día de programa se repite: los días
   29–31 del periodo vuelven a la semana 4, y repetir el último peldaño repite
   el mes entero. El segundo entrenamiento sobrescribía al primero —series,
   pesos y notas— y movía la fila a la fecha nueva.

   Ninguna fila existente puede violar la restricción nueva: ya son únicas
   sobre un subconjunto de sus columnas, y `log_date` es not null.

   La restricción vieja se queda A PROPÓSITO. El código en producción hace
   upsert nombrándola como destino: sin ella, fallarían todos los guardados
   hasta que termine el deploy. La quita la 025, después del deploy.
   ============================================================ */

alter table progress_logs
  add constraint progress_logs_profile_day_date_key
  unique (profile_id, program_day_id, log_date);
