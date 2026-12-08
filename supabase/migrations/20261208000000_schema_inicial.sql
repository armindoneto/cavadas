-- Cavadas Padaria: schema inicial
--
-- Tudo fica no schema "cavadas", separado do schema "public", para o sistema poder
-- dividir um projeto Supabase com outro sistema sem misturar tabelas.
-- Depois de rodar, exponha o schema na API:
--   Project Settings > Data API > Exposed schemas > adicionar "cavadas".
--
-- Senha inicial da Administração: cavadas  (troque pelo próprio sistema, em "Alterar senha").

create schema if not exists cavadas;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Contas e credores
-- ---------------------------------------------------------------------------

create table cavadas.categorias (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  criado_em timestamptz not null default now()
);
create unique index categorias_nome_idx on cavadas.categorias (lower(nome));

create table cavadas.credores (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  categoria_id uuid not null references cavadas.categorias (id),
  criado_em timestamptz not null default now()
);

create table cavadas.contas (
  id uuid primary key default gen_random_uuid(),
  credor_id uuid not null references cavadas.credores (id),
  valor numeric(12, 2) not null check (valor > 0),
  vencimento date not null,
  descricao text,
  pago boolean not null default false,
  data_pagamento date,
  pago_por text, -- preenchido quando a conta foi paga por outra pessoa
  criado_em timestamptz not null default now()
);
create index contas_vencimento_idx on cavadas.contas (vencimento);
create index contas_credor_idx on cavadas.contas (credor_id);

-- ---------------------------------------------------------------------------
-- Escala
-- ---------------------------------------------------------------------------

create table cavadas.funcionarios (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cargo text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- Período em que o funcionário não pode trabalhar.
-- Se dia_inteiro = false, vale só entre hora_inicio e hora_fim de cada dia do período.
create table cavadas.indisponibilidades (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references cavadas.funcionarios (id) on delete cascade,
  data_inicio date not null,
  data_fim date not null,
  dia_inteiro boolean not null default true,
  hora_inicio time,
  hora_fim time,
  motivo text,
  criado_em timestamptz not null default now(),
  check (data_fim >= data_inicio),
  check (dia_inteiro or (hora_inicio is not null and hora_fim is not null and hora_fim > hora_inicio))
);
create index indisp_periodo_idx on cavadas.indisponibilidades (data_inicio, data_fim);

create table cavadas.turnos (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references cavadas.funcionarios (id) on delete cascade,
  data date not null,
  hora_inicio time not null,
  hora_fim time not null,
  criado_em timestamptz not null default now(),
  check (hora_fim > hora_inicio)
);
create index turnos_data_idx on cavadas.turnos (data);

-- Configuração da escala (linha única):
--   semana: horário normal de cada dia da semana, ex. {"0": {"aberto": true, "abertura": 6, "fechamento": 21}, ...}
--   minimos: mínimo de funcionários por hora, ex. {"6": 3, "7": 3}; horas sem valor usam minimo_padrao
create table cavadas.config_escala (
  id int primary key default 1 check (id = 1),
  semana jsonb not null,
  minimo_padrao int not null default 2 check (minimo_padrao >= 0),
  minimos jsonb not null default '{}'::jsonb
);

-- Feriados e datas com horário diferente do normal
create table cavadas.horarios_especiais (
  id uuid primary key default gen_random_uuid(),
  data date not null unique,
  descricao text not null,
  aberto boolean not null default true,
  abertura int not null default 6 check (abertura between 0 and 23),
  fechamento int not null default 21 check (fechamento between 1 and 24)
);

-- ---------------------------------------------------------------------------
-- Help Desk
-- ---------------------------------------------------------------------------

create table cavadas.notas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null default '',
  texto text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Acesso à Administração: uma senha única, sem usuário.
--
-- A senha fica com hash (bcrypt) em admin_senha. Ao entrar, cavadas.entrar(senha)
-- devolve um código de sessão; o site envia esse código no cabeçalho
-- "x-cavadas-token" de cada pedido, e as regras abaixo (RLS) só liberam os dados
-- da Administração quando o código é válido. As duas tabelas não são acessíveis
-- pela API: só pelas funções.
-- ---------------------------------------------------------------------------

create table cavadas.admin_senha (
  id int primary key default 1 check (id = 1),
  hash text not null,
  atualizado_em timestamptz not null default now()
);

create table cavadas.sessoes (
  token uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '30 days'
);

-- Código de sessão enviado no cabeçalho do pedido (ou null)
create or replace function cavadas.token_requisicao()
returns uuid
language plpgsql
stable
set search_path = cavadas, pg_temp
as $$
begin
  return (nullif(current_setting('request.headers', true), '')::json ->> 'x-cavadas-token')::uuid;
exception when others then
  return null;
end;
$$;

-- O pedido atual está numa sessão de Administração válida?
create or replace function cavadas.e_admin()
returns boolean
language sql
stable
security definer
set search_path = cavadas, pg_temp
as $$
  select exists (
    select 1 from cavadas.sessoes
    where token = cavadas.token_requisicao() and expira_em > now()
  );
$$;

-- Confere a senha e abre uma sessão. Devolve o código da sessão, ou null se a senha estiver errada.
create or replace function cavadas.entrar(senha text)
returns uuid
language plpgsql
volatile
security definer
set search_path = cavadas, extensions, pg_temp
as $$
declare
  novo uuid;
begin
  if not exists (select 1 from cavadas.admin_senha where hash = extensions.crypt(senha, hash)) then
    perform pg_sleep(0.5); -- atrasa tentativas seguidas
    return null;
  end if;
  delete from cavadas.sessoes where expira_em < now();
  insert into cavadas.sessoes default values returning token into novo;
  return novo;
end;
$$;

-- Encerra a sessão atual
create or replace function cavadas.sair()
returns void
language sql
volatile
security definer
set search_path = cavadas, pg_temp
as $$
  delete from cavadas.sessoes where token = cavadas.token_requisicao();
$$;

-- Troca a senha (só dentro da Administração). Encerra as outras sessões abertas.
-- Devolve false se a senha atual estiver errada.
create or replace function cavadas.alterar_senha(senha_atual text, nova_senha text)
returns boolean
language plpgsql
volatile
security definer
set search_path = cavadas, extensions, pg_temp
as $$
begin
  if not cavadas.e_admin() then
    raise exception 'Acesso negado';
  end if;
  if length(coalesce(nova_senha, '')) < 4 then
    raise exception 'A nova senha deve ter pelo menos 4 caracteres';
  end if;
  if not exists (select 1 from cavadas.admin_senha where hash = extensions.crypt(senha_atual, hash)) then
    return false;
  end if;
  update cavadas.admin_senha
    set hash = extensions.crypt(nova_senha, extensions.gen_salt('bf')), atualizado_em = now();
  delete from cavadas.sessoes where token <> cavadas.token_requisicao();
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
--
-- Escala (funcionários, indisponibilidades, turnos, horários): leitura pública,
-- porque a Escala do dia e a Escala mensal abrem sem senha. Escrita só na Administração.
-- Contas, credores, categorias e Help Desk: só na Administração.
-- ---------------------------------------------------------------------------

alter table cavadas.categorias enable row level security;
alter table cavadas.credores enable row level security;
alter table cavadas.contas enable row level security;
alter table cavadas.funcionarios enable row level security;
alter table cavadas.indisponibilidades enable row level security;
alter table cavadas.turnos enable row level security;
alter table cavadas.config_escala enable row level security;
alter table cavadas.horarios_especiais enable row level security;
alter table cavadas.notas enable row level security;
alter table cavadas.admin_senha enable row level security;
alter table cavadas.sessoes enable row level security;

create policy "admin" on cavadas.categorias for all using (cavadas.e_admin()) with check (cavadas.e_admin());
create policy "admin" on cavadas.credores for all using (cavadas.e_admin()) with check (cavadas.e_admin());
create policy "admin" on cavadas.contas for all using (cavadas.e_admin()) with check (cavadas.e_admin());
create policy "admin" on cavadas.notas for all using (cavadas.e_admin()) with check (cavadas.e_admin());

create policy "leitura publica" on cavadas.funcionarios for select using (true);
create policy "leitura publica" on cavadas.indisponibilidades for select using (true);
create policy "leitura publica" on cavadas.turnos for select using (true);
create policy "leitura publica" on cavadas.config_escala for select using (true);
create policy "leitura publica" on cavadas.horarios_especiais for select using (true);

create policy "admin" on cavadas.funcionarios for all using (cavadas.e_admin()) with check (cavadas.e_admin());
create policy "admin" on cavadas.indisponibilidades for all using (cavadas.e_admin()) with check (cavadas.e_admin());
create policy "admin" on cavadas.turnos for all using (cavadas.e_admin()) with check (cavadas.e_admin());
create policy "admin" on cavadas.config_escala for all using (cavadas.e_admin()) with check (cavadas.e_admin());
create policy "admin" on cavadas.horarios_especiais for all using (cavadas.e_admin()) with check (cavadas.e_admin());

-- admin_senha e sessoes: sem políticas (nenhum acesso direto pela API).

-- ---------------------------------------------------------------------------
-- Permissões do schema (um schema novo não vem liberado para a API).
-- O RLS acima continua decidindo quais linhas cada papel enxerga ou altera.
-- ---------------------------------------------------------------------------

grant usage on schema cavadas to anon, authenticated, service_role;
grant all on all tables in schema cavadas to service_role;
grant select, insert, update, delete on
  cavadas.categorias, cavadas.credores, cavadas.contas,
  cavadas.funcionarios, cavadas.indisponibilidades, cavadas.turnos,
  cavadas.config_escala, cavadas.horarios_especiais, cavadas.notas
to anon, authenticated;
revoke all on cavadas.admin_senha, cavadas.sessoes from anon, authenticated;

revoke execute on all functions in schema cavadas from public;
grant execute on function cavadas.e_admin(), cavadas.token_requisicao() to anon, authenticated, service_role;
grant execute on function cavadas.entrar(text), cavadas.sair(), cavadas.alterar_senha(text, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Dados iniciais
-- ---------------------------------------------------------------------------

insert into cavadas.admin_senha (hash) values (extensions.crypt('cavadas', extensions.gen_salt('bf')));

insert into cavadas.categorias (nome) values ('Contas Fixas'), ('Gastos Individuais'), ('Fornecedor');

insert into cavadas.config_escala (semana) values ('{
  "0": {"aberto": true, "abertura": 6, "fechamento": 21},
  "1": {"aberto": true, "abertura": 6, "fechamento": 21},
  "2": {"aberto": true, "abertura": 6, "fechamento": 21},
  "3": {"aberto": true, "abertura": 6, "fechamento": 21},
  "4": {"aberto": true, "abertura": 6, "fechamento": 21},
  "5": {"aberto": true, "abertura": 6, "fechamento": 21},
  "6": {"aberto": true, "abertura": 6, "fechamento": 21}
}'::jsonb);
