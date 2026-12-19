# Cavadas Padaria — orientações para o assistente

Sistema de gestão da Cavadas Padaria (Vite + React + TypeScript, dados no Supabase no
schema `cavadas`). Veja o README para a estrutura e a configuração.

## Combinados com o dono do projeto

- **Versão a cada envio para a `main`:** sempre que o usuário pedir para levar à `main`,
  antes do push suba a versão no `package.json` (é ela que aparece no rodapé do menu):
  - padrão: último número (ajustes), ex. 0.3.3 → 0.3.4;
  - número do meio só quando o usuário disser que é uma versão maior, ex. 0.3.4 → 0.4.0.
  Use `npm version X.Y.Z --no-git-tag-version`, rode o build e faça um commit "Versão X.Y.Z".
  Informe a nova versão na resposta.
- **Notas de Atualização** (Help Desk, texto editado pelo desenvolvedor no próprio sistema): a cada
  envio para a `main`, entregue na resposta o trecho da nova versão pronto para colar, no formato
  usado lá (linha `vX.Y.Z` seguida de itens com `- `, em linguagem para o usuário final). O assistente
  não edita esse texto no banco.
- **Release no GitHub:** é criada sozinha pela automação `.github/workflows/release.yml` quando a
  `main` recebe uma versão nova no `package.json` (o assistente não consegue criar releases pela API).
  Junto com a subida de versão, crie `.github/releases/vX.Y.Z.md` com os mesmos itens das Notas de
  Atualização (sem a linha `vX.Y.Z`); ele vira a descrição da release.
- **SQL novo (migrations):** toda alteração que criar arquivo em `supabase/migrations/` deve
  ser avisada logo no começo da resposta, com o nome do arquivo, lembrando de rodá-lo no
  SQL Editor do Supabase **antes** de publicar. Cada arquivo roda uma única vez.
- **Senhas:** o repositório é público. Nunca escreva senhas em texto em arquivos, commits ou
  mensagens; no banco guarde só o hash (bcrypt via `extensions.crypt`).
- **Interface em português**, textos para o usuário final (dono da padaria).

## Dados

- Toda operação deve gravar só o que mudou (registro a registro, campos alterados), para não
  sobrescrever alterações feitas em outra aba ou aparelho. Evite "salvar o estado inteiro".
- Nomes internos `fornecedor*` correspondem a **credores** no banco e na interface.
- O Supabase usa `pg_safeupdate` nas chamadas pela API: todo `UPDATE`/`DELETE` (em funções SQL
  e no supabase-js) precisa de `WHERE`/filtro, mesmo em tabelas de uma linha só (`where id = 1`).
  O Postgres local de testes não tem essa extensão, então confira isso no código.
