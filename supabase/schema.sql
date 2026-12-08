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
  criado_em timestamptz not null default now()
);

create index if not exists contas_vencimento_idx on contas (vencimento);
create index if not exists contas_fornecedor_idx on contas (fornecedor_id);
