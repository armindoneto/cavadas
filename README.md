# Cavadas Padaria · Gestão

Esboço do sistema de gestão da Cavadas Padaria. Módulos: **Contas e Credores**, **Escala** e **Controle**.

## Funcionalidades

- **Credores**: cadastro com nome e categoria, busca, filtro por categoria, edição e remoção.
  - É possível criar uma **nova categoria na hora** do cadastro (opção "+ Nova categoria…").
- **Contas a pagar**: lançamento com data de vencimento, valor, credor e descrição opcional.
  - Também é possível cadastrar um credor novo direto no lançamento da conta.
  - Tipos de lançamento: **Única**, **Parcelada** (valor e quantidade de parcelas, uma por mês) e
    **Todo mês** (conta mensal).
- **Contas mensais**: modelos de contas que se repetem. A conta de cada mês é criada sozinha ao abrir
  o mês. Valor e/ou vencimento podem ser fixos ou variáveis; os variáveis entram com valor estimado
  (último confirmado) e marcados como **A confirmar** até serem editados. Excluir a conta de um mês
  não a recria; para parar de vez, **Encerrar** o modelo.
  - Listagem **filtrada por mês**, com resumo (total, pago pela padaria, pago por outras pessoas,
    a pagar, vencendo, atrasado).
  - Aviso visual por situação: **paga** (verde), **vence em até 7 dias** (amarelo), **atrasada** (vermelho).
  - Filtros rápidos por situação, editar e excluir.
  - Ao marcar como paga, informa a data do pagamento e, se for o caso, quem pagou (outra pessoa).
  - **Relatório do mês** em A4, pronto para imprimir ou salvar em PDF, com situação, datas de
    pagamento e destaque das contas pagas por outras pessoas.
  - Alerta quando há contas atrasadas em outros meses.

### Escala

- **Funcionários**: cadastro com nome, função e categoria (**Funcionário** ou **Administrador**); podem
  ser desativados sem perder o histórico. Sem senha, só aparecem a escala e as indisponibilidades dos
  da categoria Funcionário (o banco nem envia as dos administradores).
- **Indisponibilidades**: períodos em que o funcionário não pode trabalhar — dias inteiros
  ou apenas algumas horas (o horário vale para cada dia do período), com motivo opcional.
  Também podem se repetir **toda semana** em dias escolhidos (ex.: toda segunda, das 08:00 às 12:00),
  com ou sem data para terminar.
- **Filtro da escala** (Administração): o botão "Filtro" da Escala diária e da Escala mensal abre a lista
  de funcionários para ocultar as linhas de cada um. O filtro é o mesmo nas duas páginas e fica salvo
  no aparelho; a cobertura de cada hora continua contando todos.
- **Escala diária**: grade funcionários × horas. Clique ou arraste para escalar/remover.
  Horas indisponíveis ficam bloqueadas. Mostra, por hora, quantos estão escalados e quantos
  estariam disponíveis, destacando as horas abaixo do mínimo. Permite copiar a escala de outro dia.
- **Escala mensal**: planilha com os funcionários nas linhas e os dias do mês nas colunas, com o
  horário de cada um em cada célula. Filtrando por funcionário, mostra um calendário (uma semana
  por linha) com o período de trabalho dentro de cada dia. Disponível também sem Administração,
  mas os totais de horas (por semana e no mês/período) só aparecem na Administração.
- **Liberação de semanas**: sem senha, só aparecem as semanas (segunda a domingo) liberadas pela
  Administração, na Escala diária e na Escala mensal; o banco nem envia os turnos das outras. A
  Administração libera/bloqueia pela faixa da Escala mensal ou pelo botão na Escala diária.
- **Cobertura da semana**: mapa de calor dias × horas com escalados/mínimo, para identificar
  rapidamente dias e horários com falta de pessoal.
- **Horário de funcionamento**: horário normal de cada dia da semana (ou fechado), feriados e datas
  especiais com horário próprio (com importação dos feriados nacionais do ano) e mínimo de
  funcionários para cada hora.

### Controle

- **Caixa**: controle diário de dois saldos, sem lançar cada movimento: **Caixa** (vendas no dinheiro)
  e **Conta** (vendas na máquina, pix na máquina e pix direto). Cada um tem seu valor inicial (o
  fechamento do dia anterior, ou ajustado à mão com aviso da diferença). Retiradas escolhem de qual
  saldo saem e podem ser marcadas como transferência para o outro (caixa → conta ou conta → caixa).
  Fechamento de cada saldo = inicial + vendas − retiradas − transferido + recebido, e vira o valor
  inicial do dia seguinte. Mostra os dias do mês com os totais. Só na Administração.
- **Encomendas**: encomendas de produtos com prazo (data e horário) de entrega, valor, cliente (nome,
  telefone e e-mail), sinal recebido, valor total pago, prazo para pagamento e observação (mostrada
  num balão ao passar o mouse na encomenda). Destaque faltando 2 dias (amarelo), 1 dia (laranja), no
  dia e atrasadas (vermelho); pagamento vencido em vermelho. Marcar como entregue. Só na Administração.

### Help Desk

Botão **📝 Help Desk** no rodapé do menu (só na Administração):

- **📋 Notas de Atualização**: sempre no topo; texto com o que mudou em cada versão. A Administração
  lê; só quem entra com a senha de desenvolvedor edita.
- **Chamados** em formato de conversa entre **Administração** e **Desenvolvedor** (o autor de cada
  mensagem é definido pelo banco, conforme a senha usada). Enter envia, Shift+Enter quebra a linha.
  Podem ser fixados (amarelo) e marcados como resolvidos (verde, vão para o fim da lista).
  Cada um exclui as próprias mensagens; o desenvolvedor pode excluir qualquer uma.

### Celular

Em telas pequenas, o menu lateral dá lugar a uma **barra inferior** (Contas, Escala, Help Desk e
Acesso) cujas abas abrem **bandejas** com os submenus, e a uma barra superior com o nome da tela.
As tabelas viram cartões, e no Help Desk a conversa abre em tela cheia.

## Como rodar

```bash
npm install
npm run dev
```

## Banco de dados (Supabase)

O sistema usa um schema próprio do Postgres, chamado `cavadas`. Assim ele pode dividir um
projeto Supabase com outro sistema sem misturar tabelas.

1. No **SQL Editor** do projeto Supabase, rode, em ordem de data, o conteúdo de cada arquivo de
   `supabase/migrations/`. Nada fora do schema `cavadas` é alterado.
2. Em **Project Settings → Data API → Exposed schemas**, adicione `cavadas` e salve. Sem isso o
   site não enxerga as tabelas.
3. Na **Vercel** (Settings → Environment Variables) e no `.env.local` para rodar na sua máquina,
   configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` (veja `.env.example`; os dois
   ficam em Project Settings → API Keys / Data API). Depois faça um novo deploy.
4. Entre na **Administração** com a senha inicial `cavadas` e troque-a no ícone **🔑**.

Quando uma atualização trouxer um arquivo novo em `supabase/migrations/`, rode-o no SQL Editor
**antes** de publicar a nova versão. Cada arquivo roda uma única vez.

### Acesso

- Sem senha: apenas **Escala diária** e **Escala mensal**, só para consulta, com os funcionários da
  categoria Funcionário.
- **Administração**: uma senha única, guardada com hash no banco. Ao entrar, o banco devolve um
  código de sessão (válido por 30 dias) que o site envia em cada pedido; as regras do banco (RLS)
  só liberam contas, credores, cadastros e Help Desk com esse código. Trocar a senha encerra as
  sessões abertas em outros aparelhos.

### Modo local

Sem as variáveis do Supabase, os dados ficam no `localStorage` do navegador e a Administração
abre sem senha. Útil para testes.

## Estrutura

```
src/
  data/        camada de dados: interface, modo local (localStorage), supabase/, acesso e sincronização
  pages/       ContasPage, FornecedoresPage (Credores), RelatorioContas
  pages/escala EscalaDia, CoberturaSemana, Funcionarios, Indisponibilidades
  components/  Modal, CategoriaSelect
  utils/       formatação, situação das contas e cálculos de escala/cobertura
supabase/      migrations do schema `cavadas`
```
