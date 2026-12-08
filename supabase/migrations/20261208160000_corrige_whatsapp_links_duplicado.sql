-- Corrige prefixo 55 duplicado em links públicos do WhatsApp oficial.
update public.links
set url = replace(url, '555517976005583', '5517976005583')
where url like '%555517976005583%';
