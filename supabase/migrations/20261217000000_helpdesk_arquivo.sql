-- Help Desk: arquivo de chamados (só o desenvolvedor arquiva e vê o arquivo)

alter table cavadas.notas
  add column arquivada boolean not null default false,
  add column arquivada_em timestamptz;

-- Só o desenvolvedor pode arquivar ou desarquivar
create or replace function cavadas.proteger_arquivo_nota()
returns trigger
language plpgsql
security definer
set search_path = cavadas, pg_temp
as $$
begin
  if new.arquivada is distinct from old.arquivada and coalesce(cavadas.perfil_atual(), '') <> 'dev' then
    raise exception 'Somente o desenvolvedor pode arquivar chamados';
  end if;
  return new;
end;
$$;

create trigger notas_arquivo
  before update on cavadas.notas
  for each row execute function cavadas.proteger_arquivo_nota();

-- Chamado visível para quem está na sessão: os não arquivados; o desenvolvedor vê todos
create or replace function cavadas.nota_visivel(arquivada boolean)
returns boolean
language sql
stable
security definer
set search_path = cavadas, pg_temp
as $$
  select cavadas.e_admin() and (not arquivada or cavadas.perfil_atual() = 'dev');
$$;
revoke execute on function cavadas.nota_visivel(boolean) from public;
grant execute on function cavadas.nota_visivel(boolean) to anon, authenticated, service_role;

drop policy "admin" on cavadas.notas;
create policy "ver e alterar" on cavadas.notas for all
  using (cavadas.nota_visivel(arquivada)) with check (cavadas.nota_visivel(arquivada));

-- Mensagens de chamado arquivado também ficam fora do alcance da Administração
drop policy "ler" on cavadas.notas_mensagens;
drop policy "enviar" on cavadas.notas_mensagens;
drop policy "alterar" on cavadas.notas_mensagens;
drop policy "excluir" on cavadas.notas_mensagens;

create policy "ler" on cavadas.notas_mensagens for select
  using (exists (select 1 from cavadas.notas n where n.id = nota_id and cavadas.nota_visivel(n.arquivada)));
create policy "enviar" on cavadas.notas_mensagens for insert
  with check (exists (select 1 from cavadas.notas n where n.id = nota_id and cavadas.nota_visivel(n.arquivada)));
create policy "alterar" on cavadas.notas_mensagens for update
  using (exists (select 1 from cavadas.notas n where n.id = nota_id and cavadas.nota_visivel(n.arquivada)));
create policy "excluir" on cavadas.notas_mensagens for delete
  using (
    exists (select 1 from cavadas.notas n where n.id = nota_id and cavadas.nota_visivel(n.arquivada))
    and (autor = cavadas.perfil_atual() or cavadas.perfil_atual() = 'dev')
  );
