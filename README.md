# Cavadas Padaria · Gestão

Esboço do sistema de gestão da Cavadas Padaria. Módulos: **Contas e Credores** e **Escala**.

## Funcionalidades

- **Credores**: cadastro com nome e categoria, busca, filtro por categoria, edição e remoção.
  - É possível criar uma **nova categoria na hora** do cadastro (opção "+ Nova categoria…").
- **Contas a pagar**: lançamento com data de vencimento, valor, credor e descrição opcional.
  - Também é possível cadastrar um credor novo direto no lançamento da conta.
  - Listagem **filtrada por mês**, com resumo (total, pago pela padaria, pago por outras pessoas,
    a pagar, vencendo, atrasado).
  - Aviso visual por situação: **paga** (verde), **vence em até 7 dias** (amarelo), **atrasada** (vermelho).
  - Filtros rápidos por situação, editar e excluir.
  - Ao marcar como paga, informa a data do pagamento e, se for o caso, quem pagou (outra pessoa).
  - **Relatório do mês** em A4, pronto para imprimir ou salvar em PDF, com situação, datas de
    pagamento e destaque das contas pagas por outras pessoas.
  - Alerta quando há contas atrasadas em outros meses.

### Escala

- **Funcionários**: cadastro com nome e função; podem ser desativados sem perder o histórico.
- **Indisponibilidades**: períodos em que o funcionário não pode trabalhar — dias inteiros
  ou apenas algumas horas (o horário vale para cada dia do período), com motivo opcional.
- **Escala do dia**: grade funcionários × horas. Clique ou arraste para escalar/remover.
  Horas indisponíveis ficam bloqueadas. Mostra, por hora, quantos estão escalados e quantos
  estariam disponíveis, destacando as horas abaixo do mínimo. Permite copiar a escala de outro dia.
- **Escala mensal**: planilha com os funcionários nas linhas e os dias do mês nas colunas, com o
  horário de cada um em cada célula. Filtrando por funcionário, mostra um calendário (uma semana
  por linha) com o período de trabalho dentro de cada dia. Disponível também sem Administração.
- **Cobertura da semana**: mapa de calor dias × horas com escalados/mínimo, para identificar
  rapidamente dias e horários com falta de pessoal.
- **Horário de funcionamento**: horário normal de cada dia da semana (ou fechado), feriados e datas
  especiais com horário próprio (com importação dos feriados nacionais do ano) e mínimo de
  funcionários para cada hora.

### Help Desk

Botão **📝 Help Desk** no rodapé do menu: notas simples com título opcional e texto, busca,
edição e exclusão (Ctrl+S salva). Disponível apenas no perfil de Administração.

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
2. Criar implementações de `FinanceiroRepository` e `EscalaRepository` usando o Supabase.
3. Trocar as implementações combinadas em `src/data/index.ts`.

As telas não precisam ser alteradas.

## Estrutura

```
src/
  data/        camada de dados (interface, localStorage, hook useDados)
  pages/       ContasPage, FornecedoresPage (Credores), RelatorioContas
  pages/escala EscalaDia, CoberturaSemana, Funcionarios, Indisponibilidades
  components/  Modal, CategoriaSelect
  utils/       formatação, situação das contas e cálculos de escala/cobertura
supabase/      esquema SQL para a futura migração
```
