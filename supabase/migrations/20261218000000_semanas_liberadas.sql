-- Escala: semanas liberadas para os usuários sem senha
--
-- A Administração marca cada semana (domingo a sábado) como liberada. Sem senha, só aparecem
-- os turnos das semanas liberadas; o banco nem envia os das outras.

create table cavadas.semanas_liberadas (
  inicio date primary key check (extract(dow from inicio) = 0), -- domingo da semana
  liberada_em timestamptz not null default now()
);

alter table cavadas.semanas_liberadas enable row level security;
create policy "leitura publica" on cavadas.semanas_liberadas for select using (true);
create policy "admin" on cavadas.semanas_liberadas for all using (cavadas.e_admin()) with check (cavadas.e_admin());

grant select, insert, delete on cavadas.semanas_liberadas to anon, authenticated;
grant all on cavadas.semanas_liberadas to service_role;

-- Turnos: sem senha, só os de semanas liberadas
drop policy "leitura publica" on cavadas.turnos;
create policy "leitura" on cavadas.turnos for select using (
  cavadas.e_admin()
  or exists (
    select 1 from cavadas.semanas_liberadas s
    where s.inicio = turnos.data - extract(dow from turnos.data)::int
  )
);

-- Para ninguém deixar de ver o que já via: libera as semanas passadas e a atual que têm turnos
insert into cavadas.semanas_liberadas (inicio)
  select distinct data - extract(dow from data)::int
  from cavadas.turnos
  where data - extract(dow from data)::int <= current_date - extract(dow from current_date)::int
on conflict do nothing;
