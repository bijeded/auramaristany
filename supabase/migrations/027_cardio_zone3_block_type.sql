/* 027 — Nuevo tipo de bloque 'cardio_zone3' (Calculadora Cardio Zona 3).

   Los días y los pilares comparten el editor, así que los dos CHECK tienen que
   aceptarlo. Cada uno conserva los valores que ya tenía: el de los pilares
   sigue sin 'agendar', igual que antes de este cambio.

   Sólo amplía lo permitido: ninguna fila existente puede dejar de cumplirlo. La
   lista del código está en lib/content/block-types.ts y cambia a la vez. */

begin;

alter table program_day_blocks drop constraint program_day_blocks_block_type_check;
alter table program_day_blocks add constraint program_day_blocks_block_type_check
  check (block_type in ('text','youtube','pdf','image','exercise_list','cardio_zone2','cardio_zone3','agendar'));

alter table program_pillar_blocks drop constraint program_pillar_blocks_block_type_check;
alter table program_pillar_blocks add constraint program_pillar_blocks_block_type_check
  check (block_type in ('text','youtube','pdf','image','exercise_list','cardio_zone2','cardio_zone3'));

commit;
