# Cavadas Padaria · Gestão

Esboço do sistema de gestão da Cavadas Padaria. Primeiro módulo: **Contas e Fornecedores**.

## Funcionalidades

- **Fornecedores**: cadastro com nome e categoria, busca, filtro por categoria, edição e remoção.
  - É possível criar uma **nova categoria na hora** do cadastro (opção "+ Nova categoria…").
- **Contas a pagar**: lançamento com data de vencimento, valor, fornecedor e descrição opcional.
  - Também é possível cadastrar um fornecedor novo direto no lançamento da conta.
  - Listagem **filtrada por mês**, com resumo (total, pago, a pagar, vencendo, atrasado).
  - Aviso visual por situação: **paga** (verde), **vence em até 7 dias** (amarelo), **atrasada** (vermelho).
  - Filtros rápidos por situação, marcar/desmarcar como paga, editar e excluir.
  - Alerta quando há contas atrasadas em outros meses.

## Como rodar

```bash
npm install
npm run dev
```

## Armazenamento

Por enquanto os dados ficam no `localStorage` do navegador.

O acesso a dados passa pela interface `DataRepository` (`src/data/repository.ts`).
Para conectar ao Supabase:

1. Rodar `supabase/schema.sql` no projeto Supabase.
2. Criar `src/data/supabaseRepository.ts` implementando `DataRepository`.
3. Trocar a implementação exportada em `src/data/index.ts`.

As telas não precisam ser alteradas.

## Estrutura

```
src/
  data/        camada de dados (interface, localStorage, hook useDados)
  pages/       ContasPage, FornecedoresPage
  components/  Modal, CategoriaSelect
  utils/       formatação (moeda, datas) e cálculo de situação das contas
supabase/      esquema SQL para a futura migração
```
