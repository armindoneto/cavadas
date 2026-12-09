-- Help Desk em formato de chamados: cada nota passa a ter uma conversa (mensagens)

create table cavadas.notas_mensagens (
  id uuid primary key default gen_random_uuid(),
  nota_id uuid not null references cavadas.notas (id) on delete cascade,
  texto text not null check (length(btrim(texto)) > 0),
  criado_em timestamptz not null default now()
);
create index notas_mensagens_nota_idx on cavadas.notas_mensagens (nota_id, criado_em);

-- O texto das notas que já existiam vira a primeira mensagem do chamado
insert into cavadas.notas_mensagens (nota_id, texto, criado_em)
  select id, texto, criado_em from cavadas.notas where btrim(texto) <> '';
update cavadas.notas set texto = '' where btrim(texto) <> '';

alter table cavadas.notas_mensagens enable row level security;
create policy "admin" on cavadas.notas_mensagens for all using (cavadas.e_admin()) with check (cavadas.e_admin());

grant select, insert, update, delete on cavadas.notas_mensagens to anon, authenticated;
grant all on cavadas.notas_mensagens to service_role;
