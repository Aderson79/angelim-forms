-- Mensagens de WhatsApp para o doador, uma para cada situação da doação:
--   confirmacao   → nada recebido ainda (ao registrar a doação)
--   lembrete      → recebido em parte (lista o que falta)
--   agradecimento → tudo recebido
-- Marcadores: {nome}, {protocolo}, {itens}, {faltando}, {prazo}, {local}.
alter table public.settings
  add column if not exists wa_confirmacao text not null default
    E'Olá, {nome}! Aqui é da Missão Angelim 🎄\nRecebemos o registro da sua doação para a Ceia de Natal 2026 (protocolo {protocolo}):\n{itens}\n\nAs entregas são até {prazo}, em {local}.\n📌 Sempre que fizer uma entrega (ou enviar um PIX), nos avise por aqui para registrarmos.\n\nObrigado por fazer parte!',
  add column if not exists wa_lembrete text not null default
    E'Olá, {nome}! Aqui é da Missão Angelim 🎄\nJá recebemos parte da sua doação (protocolo {protocolo}), muito obrigado! Ainda falta:\n{faltando}\n\nVocê pode entregar até {prazo}, em {local}.\n📌 Quando fizer a entrega (ou enviar o PIX), nos avise por aqui para registrarmos. Qualquer dúvida, é só responder esta mensagem.',
  add column if not exists wa_agradecimento text not null default
    E'Olá, {nome}! Aqui é da Missão Angelim 🎄\n✅ Confirmamos o recebimento de todos os itens da sua doação (protocolo {protocolo}):\n{itens}\n\nMuito obrigado por fazer parte da Ceia de Natal 2026!';

-- Quando cada mensagem foi enviada: {"confirmacao": "2026-12-09T10:30:00Z", ...}
alter table public.donations
  add column if not exists messages_sent jsonb not null default '{}'::jsonb;

create or replace function public.admin_update_settings(p jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  v_actor text := assert_admin();
  v_old settings;
begin
  -- Marcadores obrigatórios de cada mensagem (mostram o nome e as doações de cada pessoa).
  if (p ? 'wa_confirmacao' and (position('{nome}' in p ->> 'wa_confirmacao') = 0
                                or position('{itens}' in p ->> 'wa_confirmacao') = 0))
     or (p ? 'wa_lembrete' and (position('{nome}' in p ->> 'wa_lembrete') = 0
                                or position('{faltando}' in p ->> 'wa_lembrete') = 0))
     or (p ? 'wa_agradecimento' and (position('{nome}' in p ->> 'wa_agradecimento') = 0
                                     or position('{itens}' in p ->> 'wa_agradecimento') = 0)) then
    raise exception 'INVALID_TEMPLATE';
  end if;
  select * into v_old from settings where id = 1;
  update settings set
    form_open = coalesce((p ->> 'form_open')::boolean, form_open),
    closed_notice = coalesce(p ->> 'closed_notice', closed_notice),
    closes_at = case when p ? 'closes_at' then nullif(p ->> 'closes_at', '')::timestamptz else closes_at end,
    delivery_deadline = coalesce(p ->> 'delivery_deadline', delivery_deadline),
    delivery_place = coalesce(p ->> 'delivery_place', delivery_place),
    morning_hours = coalesce(p ->> 'morning_hours', morning_hours),
    afternoon_hours = coalesce(p ->> 'afternoon_hours', afternoon_hours),
    pix_deadline = coalesce(p ->> 'pix_deadline', pix_deadline),
    pix_key = coalesce(p ->> 'pix_key', pix_key),
    contacts = coalesce(p -> 'contacts', contacts),
    wa_confirmacao = coalesce(p ->> 'wa_confirmacao', wa_confirmacao),
    wa_lembrete = coalesce(p ->> 'wa_lembrete', wa_lembrete),
    wa_agradecimento = coalesce(p ->> 'wa_agradecimento', wa_agradecimento),
    updated_at = now()
  where id = 1;
  insert into audit_log(actor, action, details)
  values (v_actor, 'configuracoes_alteradas', jsonb_build_object('antes', to_jsonb(v_old), 'alteracoes', p));
end $$;

-- Registra que a equipe enviou uma das mensagens ao doador (ao clicar no botão do WhatsApp).
create or replace function public.admin_mark_message(p_id uuid, p_kind text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  v_actor text := assert_admin();
begin
  if p_kind not in ('confirmacao', 'lembrete', 'agradecimento') then raise exception 'NOT_FOUND'; end if;
  update donations set messages_sent = messages_sent || jsonb_build_object(p_kind, now()) where id = p_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  insert into audit_log(actor, action, donation_id, details)
  values (v_actor, 'mensagem_enviada', p_id, jsonb_build_object('mensagem', p_kind));
end $$;

revoke execute on function public.admin_mark_message(uuid, text) from public, anon;
grant execute on function public.admin_mark_message(uuid, text) to authenticated;
