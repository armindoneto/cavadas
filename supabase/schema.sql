-- Esquema inicial para quando o projeto for conectado ao Supabase.
-- Espelha os tipos de src/types.ts (nomes em snake_case).

create table if not exists categorias (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  criado_em timestamptz not null default now()
);

create table if not exists fornecedores (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  categoria_id uuid not null references categorias (id),
  criado_em timestamptz not null default now()
);

create table if not exists contas (
  id uuid primary key default gen_random_uuid(),
  fornecedor_id uuid not null references fornecedores (id),
  valor numeric(12, 2) not null check (valor > 0),
  vencimento date not null,
  descricao text,
  pago boolean not null default false,
  data_pagamento date,
  pago_por text, -- preenchido quando a conta foi paga por outra pessoa
  criado_em timestamptz not null default now()
);

create index if not exists contas_vencimento_idx on contas (vencimento);
create index if not exists contas_fornecedor_idx on contas (fornecedor_id);

-- ---------- Escala ----------

create table if not exists funcionarios (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cargo text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- Período em que o funcionário não pode trabalhar.
-- Se dia_inteiro = false, vale só entre hora_inicio e hora_fim de cada dia do período.
create table if not exists indisponibilidades (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references funcionarios (id) on delete cascade,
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

create table if not exists turnos (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references funcionarios (id) on delete cascade,
  data date not null,
  hora_inicio time not null,
  hora_fim time not null,
  criado_em timestamptz not null default now(),
  check (hora_fim > hora_inicio)
);

create table if not exists config_escala (
  id int primary key default 1 check (id = 1),
  minimo_padrao int not null default 2 check (minimo_padrao >= 0)
);

-- Horário normal de cada dia da semana (0 = domingo … 6 = sábado)
create table if not exists horario_semana (
  dia_semana int primary key check (dia_semana between 0 and 6),
  aberto boolean not null default true,
  abertura int not null default 6 check (abertura between 0 and 23),
  fechamento int not null default 21 check (fechamento between 1 and 24)
);

-- Feriados e datas com horário diferente do normal
create table if not exists horarios_especiais (
  id uuid primary key default gen_random_uuid(),
  data date not null unique,
  descricao text not null,
  aberto boolean not null default true,
  abertura int not null default 6 check (abertura between 0 and 23),
  fechamento int not null default 21 check (fechamento between 1 and 24)
);

-- Mínimo de funcionários em cada hora (horas sem linha usam config_escala.minimo_padrao)
create table if not exists minimos_por_hora (
  hora int primary key check (hora between 0 and 23),
  minimo int not null check (minimo >= 0)
);

create index if not exists indisp_periodo_idx on indisponibilidades (data_inicio, data_fim);
create index if not exists turnos_data_idx on turnos (data);

-- ---------- Anotações ----------

create table if not exists notas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null default '',
  texto text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
