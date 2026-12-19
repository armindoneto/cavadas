-- Módulo Controle: caixa diário (só na Administração)
-- Um registro por dia com o valor final; o valor inicial vem do valor final do dia anterior
-- (valor_inicial só é gravado quando a Administração ajusta, ou no primeiro dia).

create table cavadas.caixa_dias (
  id uuid primary key default gen_random_uuid(),
  data date not null unique,
  valor_inicial numeric(12, 2) check (valor_inicial >= 0), -- vazio = usa o valor final do dia anterior
  valor_final numeric(12, 2) check (valor_final >= 0),
  atualizado_em timestamptz not null default now()
);

create table cavadas.caixa_retiradas (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  valor numeric(12, 2) not null check (valor > 0),
  descricao text,
  criado_em timestamptz not null default now()
);
create index caixa_retiradas_data_idx on cavadas.caixa_retiradas (data);

alter table cavadas.caixa_dias enable row level security;
alter table cavadas.caixa_retiradas enable row level security;
create policy "admin" on cavadas.caixa_dias for all using (cavadas.e_admin()) with check (cavadas.e_admin());
create policy "admin" on cavadas.caixa_retiradas for all using (cavadas.e_admin()) with check (cavadas.e_admin());

grant select, insert, update, delete on cavadas.caixa_dias, cavadas.caixa_retiradas to anon, authenticated;
grant all on cavadas.caixa_dias, cavadas.caixa_retiradas to service_role;
