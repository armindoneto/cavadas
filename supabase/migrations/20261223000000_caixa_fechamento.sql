-- Caixa: o fechamento passa a ser calculado pelas vendas do dia
-- fechamento = valor inicial + dinheiro + máquina + pix direto + pix na máquina − retiradas

alter table cavadas.caixa_dias
  add column vendas_dinheiro numeric(12, 2) not null default 0 check (vendas_dinheiro >= 0),
  add column vendas_maquina numeric(12, 2) not null default 0 check (vendas_maquina >= 0),
  add column pix_direto numeric(12, 2) not null default 0 check (pix_direto >= 0),
  add column pix_maquina numeric(12, 2) not null default 0 check (pix_maquina >= 0),
  add column fechado_em timestamptz, -- vazio = caixa do dia ainda aberto
  drop column valor_final;
