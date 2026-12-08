-- Senha de desenvolvedor
--
-- Uma segunda senha que também abre a Administração. Ela não aparece no sistema e
-- não pode ser trocada por ele: só por uma nova migration.
-- Fica guardada apenas como hash (bcrypt); a senha em si não está neste arquivo.

create table cavadas.senha_desenvolvedor (
  id int primary key default 1 check (id = 1),
  hash text not null
);

alter table cavadas.senha_desenvolvedor enable row level security;
-- Sem políticas e sem permissões: nenhum acesso direto pela API.
revoke all on cavadas.senha_desenvolvedor from anon, authenticated;

insert into cavadas.senha_desenvolvedor (hash) values ('$2a$10$u9nGrNEededZFf1OYjgGsOu5LKmwSFbQBgN7xs6BsvKHkHy.1Ec.C');

-- A senha informada confere com a da Administração ou com a de desenvolvedor?
create or replace function cavadas.senha_confere(senha text)
returns boolean
language sql
stable
security definer
set search_path = cavadas, extensions, pg_temp
as $$
  select exists (select 1 from cavadas.admin_senha where hash = extensions.crypt(senha, hash))
      or exists (select 1 from cavadas.senha_desenvolvedor where hash = extensions.crypt(senha, hash));
$$;
revoke execute on function cavadas.senha_confere(text) from public, anon, authenticated;

-- Entrar: aceita qualquer uma das duas senhas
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
  if not cavadas.senha_confere(senha) then
    perform pg_sleep(0.5); -- atrasa tentativas seguidas
    return null;
  end if;
  delete from cavadas.sessoes where expira_em < now();
  insert into cavadas.sessoes default values returning token into novo;
  return novo;
end;
$$;

-- Alterar a senha da Administração: como "senha atual" vale também a de desenvolvedor
-- (permite redefinir a senha da Administração se ela for esquecida).
-- A senha de desenvolvedor nunca é alterada por aqui.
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
  if not cavadas.senha_confere(senha_atual) then
    return false;
  end if;
  update cavadas.admin_senha
    set hash = extensions.crypt(nova_senha, extensions.gen_salt('bf')), atualizado_em = now();
  delete from cavadas.sessoes where token <> cavadas.token_requisicao();
  return true;
end;
$$;

revoke execute on function cavadas.entrar(text), cavadas.alterar_senha(text, text) from public;
grant execute on function cavadas.entrar(text), cavadas.alterar_senha(text, text) to anon, authenticated, service_role;
