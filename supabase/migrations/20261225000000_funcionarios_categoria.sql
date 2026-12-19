-- Categorias de funcionários: Funcionários e Administradores.
-- Sem senha, só aparecem os da categoria "funcionario" (e a escala e indisponibilidades deles).

alter table cavadas.funcionarios
  add column categoria text not null default 'funcionario' check (categoria in ('funcionario', 'administrador'));

drop policy "leitura publica" on cavadas.funcionarios;
create policy "leitura" on cavadas.funcionarios for select using (
  cavadas.e_admin() or categoria = 'funcionario'
);

drop policy "leitura publica" on cavadas.indisponibilidades;
create policy "leitura" on cavadas.indisponibilidades for select using (
  cavadas.e_admin()
  or exists (
    select 1 from cavadas.funcionarios f
    where f.id = indisponibilidades.funcionario_id and f.categoria = 'funcionario'
  )
);

-- Turnos: sem senha, só das semanas liberadas e de funcionários da categoria "funcionario"
drop policy "leitura" on cavadas.turnos;
create policy "leitura" on cavadas.turnos for select using (
  cavadas.e_admin()
  or (
    exists (
      select 1 from cavadas.semanas_liberadas s
      where s.inicio = turnos.data - (extract(isodow from turnos.data)::int - 1)
    )
    and exists (
      select 1 from cavadas.funcionarios f
      where f.id = turnos.funcionario_id and f.categoria = 'funcionario'
    )
  )
);
