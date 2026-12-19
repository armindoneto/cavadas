-- Caixa dividido em dois saldos: Caixa (dinheiro) e Conta (máquina, pix direto e pix na máquina)
-- Cada um tem seu valor inicial; as retiradas dizem de qual saem e se são transferência para o outro.

alter table cavadas.caixa_dias
  add column valor_inicial_conta numeric(12, 2) check (valor_inicial_conta >= 0); -- vazio = fechamento anterior da conta

alter table cavadas.caixa_retiradas
  add column origem text not null default 'caixa' check (origem in ('caixa', 'conta')),
  add column transferencia boolean not null default false; -- true = o valor vai para o outro (caixa ⇄ conta)
