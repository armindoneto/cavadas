-- Help Desk: autor das mensagens (Administração x Desenvolvedor) e Notas de atualização
--
-- A sessão passa a guardar com qual senha se entrou: 'admin' (senha da Administração)
-- ou 'dev' (senha de desenvolvedor). O autor de cada mensagem é preenchido pelo banco.

-- ---------------------------------------------------------------------------
-- Perfil da sessão
-- ---------------------------------------------------------------------------

alter table cavadas.sessoes
  add column perfil text not null default 'admin' check (perfil in ('admin', 'dev'));

-- Perfil da sessão do pedido atual ('admin', 'dev' ou null)
create or replace function cavadas.perfil_atual()
returns text
language sql
stable
security definer
set search_path = cavadas, pg_temp
as $$
  select perfil from cavadas.sessoes
  where token = cavadas.token_requisicao() and expira_em > now();
$$;

-- Entrar: a senha de desenvolvedor abre sessão 'dev'; a da Administração, 'admin'
create or replace function cavadas.entrar(senha text)
returns uuid
language plpgsql
volatile
security definer
set search_path = cavadas, extensions, pg_temp
as $$
declare
  novo uuid;
  perfil_sessao text;
begin
  if exists (select 1 from cavadas.senha_desenvolvedor where hash = extensions.crypt(senha, hash)) then
    perfil_sessao := 'dev';
  elsif exists (select 1 from cavadas.admin_senha where hash = extensions.crypt(senha, hash)) then
    perfil_sessao := 'admin';
  else
    perform pg_sleep(0.5); -- atrasa tentativas seguidas
    return null;
  end if;
  delete from cavadas.sessoes where expira_em < now();
  insert into cavadas.sessoes (perfil) values (perfil_sessao) returning token into novo;
  return novo;
end;
$$;

revoke execute on function cavadas.perfil_atual() from public;
grant execute on function cavadas.perfil_atual() to anon, authenticated, service_role;
revoke execute on function cavadas.entrar(text) from public;
grant execute on function cavadas.entrar(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Autor das mensagens
-- ---------------------------------------------------------------------------

alter table cavadas.notas_mensagens
  add column autor text not null default 'admin' check (autor in ('admin', 'dev'));

-- O autor vem da sessão (não do site) e não pode ser trocado depois
create or replace function cavadas.definir_autor_mensagem()
returns trigger
language plpgsql
security definer
set search_path = cavadas, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    new.autor := coalesce(cavadas.perfil_atual(), 'admin');
  else
    new.autor := old.autor;
  end if;
  return new;
end;
$$;

create trigger notas_mensagens_autor
  before insert or update on cavadas.notas_mensagens
  for each row execute function cavadas.definir_autor_mensagem();

-- Cada um exclui só as próprias mensagens; o desenvolvedor pode excluir qualquer uma
drop policy "admin" on cavadas.notas_mensagens;
create policy "ler" on cavadas.notas_mensagens for select using (cavadas.e_admin());
create policy "enviar" on cavadas.notas_mensagens for insert with check (cavadas.e_admin());
create policy "alterar" on cavadas.notas_mensagens for update using (cavadas.e_admin()) with check (cavadas.e_admin());
create policy "excluir" on cavadas.notas_mensagens for delete
  using (cavadas.e_admin() and (autor = cavadas.perfil_atual() or cavadas.perfil_atual() = 'dev'));

-- ---------------------------------------------------------------------------
-- Notas de atualização (texto único; a Administração lê, só o desenvolvedor edita)
-- ---------------------------------------------------------------------------

create table cavadas.notas_atualizacao (
  id int primary key default 1 check (id = 1),
  texto text not null default '',
  atualizado_em timestamptz not null default now()
);

alter table cavadas.notas_atualizacao enable row level security;
create policy "ler" on cavadas.notas_atualizacao for select using (cavadas.e_admin());
create policy "dev edita" on cavadas.notas_atualizacao for update
  using (cavadas.perfil_atual() = 'dev') with check (cavadas.perfil_atual() = 'dev');

grant select, update on cavadas.notas_atualizacao to anon, authenticated;
grant all on cavadas.notas_atualizacao to service_role;

insert into cavadas.notas_atualizacao (texto) values ($texto$v0.4.0
- Contas mensais: contas que se repetem todo mês, com valor e vencimento fixos ou variáveis
- Contas parceladas, com opção de mudar o valor das parcelas seguintes
- Filtro por categoria do credor na lista de contas
- Indisponibilidades que se repetem em dias da semana
- Help Desk em formato de chamados, com conversa entre Administração e Desenvolvedor
- "Escala do dia" passou a se chamar "Escala diária"
- Correção da troca de senha da Administração

v0.3.4
- Ajustes internos

v0.3.3
- Help Desk: fixar chamado no topo

v0.3.2
- Alterações feitas em outra aba ou aparelho não são mais sobrescritas
- Dados atualizados ao voltar para a aba
- Help Desk: marcar como resolvido

v0.3.0
- Dados no banco (Supabase), com senha da Administração
- Indicador de sincronização no menu
$texto$);
