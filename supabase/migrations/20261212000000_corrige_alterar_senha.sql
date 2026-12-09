-- Corrige "UPDATE requires a WHERE clause" ao alterar a senha da Administração.
--
-- O Supabase ativa a extensão pg_safeupdate nas chamadas pela API, que recusa
-- UPDATE/DELETE sem WHERE. A tabela admin_senha tem uma única linha (id = 1),
-- mas o UPDATE precisa dizer isso explicitamente.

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
    set hash = extensions.crypt(nova_senha, extensions.gen_salt('bf')), atualizado_em = now()
    where id = 1;
  delete from cavadas.sessoes where token <> cavadas.token_requisicao();
  return true;
end;
$$;

revoke execute on function cavadas.alterar_senha(text, text) from public;
grant execute on function cavadas.alterar_senha(text, text) to anon, authenticated, service_role;
