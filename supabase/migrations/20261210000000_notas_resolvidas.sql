-- Help Desk: notas podem ser marcadas como resolvidas

alter table cavadas.notas
  add column resolvida boolean not null default false,
  add column resolvida_em timestamptz;
