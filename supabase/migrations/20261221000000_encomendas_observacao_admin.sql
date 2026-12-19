-- Encomendas: campo de observação e acesso só na Administração

alter table cavadas.encomendas add column observacao text;

-- Antes havia leitura pública; agora a política "admin" (já existente) vale para tudo, inclusive a leitura
drop policy "leitura publica" on cavadas.encomendas;
