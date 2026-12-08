-- Help Desk: notas podem ser fixadas no topo da lista

alter table cavadas.notas
  add column fixada boolean not null default false;
