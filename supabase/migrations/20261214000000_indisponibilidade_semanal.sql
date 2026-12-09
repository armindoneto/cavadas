-- Indisponibilidades que se repetem toda semana (ex.: toda segunda, das 08:00 às 12:00)
--
-- dias_semana: dias da semana em que vale (0 = domingo … 6 = sábado); vazio = todos os dias do período.
-- data_fim passa a ser opcional (sem data para terminar).

alter table cavadas.indisponibilidades
  add column dias_semana int[] check (dias_semana <@ array[0, 1, 2, 3, 4, 5, 6]),
  alter column data_fim drop not null;
