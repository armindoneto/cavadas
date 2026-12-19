-- As semanas voltam a ir de segunda a domingo.
--
-- semanas_liberadas guardava o domingo de cada semana; passa a guardar a segunda-feira.
-- Cada semana liberada (domingo a sábado) vira a semana que começa na segunda seguinte.

alter table cavadas.semanas_liberadas drop constraint semanas_liberadas_inicio_check;

update cavadas.semanas_liberadas
  set inicio = inicio + 1
  where extract(dow from inicio) = 0;

alter table cavadas.semanas_liberadas
  add constraint semanas_liberadas_inicio_check check (extract(isodow from inicio) = 1); -- segunda-feira

-- Turnos: sem senha, só os de semanas liberadas (agora pela segunda-feira da semana)
drop policy "leitura" on cavadas.turnos;
create policy "leitura" on cavadas.turnos for select using (
  cavadas.e_admin()
  or exists (
    select 1 from cavadas.semanas_liberadas s
    where s.inicio = turnos.data - (extract(isodow from turnos.data)::int - 1)
  )
);
