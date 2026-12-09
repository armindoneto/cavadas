-- Contas mensais (recorrentes) e contas parceladas

-- Modelo de conta que se repete todo mês
create table cavadas.recorrencias (
  id uuid primary key default gen_random_uuid(),
  credor_id uuid not null references cavadas.credores (id),
  descricao text,
  valor numeric(12, 2) not null check (valor > 0),       -- fixo, ou aproximado se valor_variavel
  valor_variavel boolean not null default false,
  dia_vencimento int not null check (dia_vencimento between 1 and 31),
  vencimento_variavel boolean not null default false,
  inicio text not null check (inicio ~ '^\d{4}-\d{2}$'),  -- primeiro mês (YYYY-MM)
  fim text check (fim ~ '^\d{4}-\d{2}$'),                 -- último mês (YYYY-MM), vazio = sem fim
  meses_pulados text[] not null default '{}',             -- meses excluídos, que não são recriados
  criado_em timestamptz not null default now(),
  check (fim is null or fim >= inicio)
);

alter table cavadas.contas
  add column recorrencia_id uuid references cavadas.recorrencias (id) on delete set null,
  add column competencia text check (competencia ~ '^\d{4}-\d{2}$'),
  add column a_confirmar boolean not null default false,
  add column parcelamento_id uuid,
  add column parcela int check (parcela > 0),
  add column total_parcelas int check (total_parcelas > 0);

-- Uma conta por modelo e por mês (evita duplicar quando duas abas geram ao mesmo tempo)
alter table cavadas.contas
  add constraint contas_recorrencia_competencia_unica unique (recorrencia_id, competencia);
create index contas_parcelamento_idx on cavadas.contas (parcelamento_id);

alter table cavadas.recorrencias enable row level security;
create policy "admin" on cavadas.recorrencias for all using (cavadas.e_admin()) with check (cavadas.e_admin());

grant select, insert, update, delete on cavadas.recorrencias to anon, authenticated;
grant all on cavadas.recorrencias to service_role;
