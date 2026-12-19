-- Módulo Controle: encomendas (menu Entregas, depois renomeado para Encomendas)
-- Sem senha: leitura. Alterações: só na Administração.

create table cavadas.encomendas (
  id uuid primary key default gen_random_uuid(),
  produto text not null check (length(btrim(produto)) > 0),
  data_entrega date not null,
  hora_entrega time,
  valor numeric(12, 2) not null default 0 check (valor >= 0),
  cliente_nome text not null check (length(btrim(cliente_nome)) > 0),
  cliente_telefone text,
  cliente_email text,
  sinal_pago boolean not null default false,
  pago boolean not null default false,        -- valor total pago
  prazo_pagamento date,
  entregue boolean not null default false,
  entregue_em timestamptz,
  criado_em timestamptz not null default now()
);
create index encomendas_entrega_idx on cavadas.encomendas (data_entrega);

alter table cavadas.encomendas enable row level security;
create policy "leitura publica" on cavadas.encomendas for select using (true);
create policy "admin" on cavadas.encomendas for all using (cavadas.e_admin()) with check (cavadas.e_admin());

grant select, insert, update, delete on cavadas.encomendas to anon, authenticated;
grant all on cavadas.encomendas to service_role;
