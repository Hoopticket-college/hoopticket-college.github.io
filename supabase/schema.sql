-- Hoopticket College · Supabase schema
-- Run once in the Supabase SQL editor (Dashboard → SQL → New query → paste → Run).
-- Safe to re-run: everything is "create or replace" / "if not exists".

-- ───────────────────────── Profiles (who may sign in, and as what) ─────────────────────────
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  email         text not null,
  nome          text not null default '',
  papel         text not null check (papel in ('admin','intern','coach')),
  treinador_id  text,                       -- coaches only: id of their doc in "treinadores"
  criado        timestamptz not null default now()
);
create unique index if not exists profiles_email_idx on public.profiles (lower(email));

-- ───────────────────────── Documents (Firestore-style store used by the pages) ─────────────
-- One row per document. path = "<collection>/<id>", e.g. "jogadores/abc", "tarefas/<uid>/itens/xyz".
create table if not exists public.docs (
  path        text primary key,
  collection  text not null,
  id          text not null,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid(),
  constraint docs_path_ok check (path = collection || '/' || id and id <> '' and id !~ '/')
);
create index if not exists docs_collection_idx on public.docs (collection);
alter table public.docs replica identity full;

create or replace function public.docs_touch() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before insert or update on public.docs for each row execute function public.docs_touch();

-- ───────────────────────── Role helpers ─────────────────────────
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select papel in ('admin','intern') from public.profiles where id = auth.uid()), false) $$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select papel = 'admin' from public.profiles where id = auth.uid()), false) $$;

-- Which collections a staff member may read / write.
create or replace function public.can_read(col text) returns boolean
language sql stable set search_path = public as $$
  select public.is_staff() and (
       col in ('jogadores','treinadores','membros','definicoes','inscricoes','chat')
    or (col in ('revisoes','privado') and public.is_admin())
    or (col ~ '^tarefas/[^/]+/itens$' and (public.is_admin() or col = 'tarefas/' || auth.uid()::text || '/itens'))
  ) $$;
create or replace function public.can_write(col text, doc_id text) returns boolean
language sql stable set search_path = public as $$
  select public.is_staff() and (
       col in ('jogadores','treinadores','inscricoes')
    or (col = 'membros' and (doc_id = auth.uid()::text or public.is_admin()))
    or (col in ('definicoes','revisoes','privado') and public.is_admin())
    or (col = 'tarefas/' || auth.uid()::text || '/itens')
    or (col = 'chat' and doc_id like auth.uid()::text || '\_%')          -- team chat: only your own messages
  ) $$;

-- Only admins may delete players and coaches (interns can still edit them). Chat: your own messages, or any as admin.
create or replace function public.can_delete(col text, doc_id text) returns boolean
language sql stable set search_path = public as $$
  select (public.can_write(col, doc_id) and (col not in ('jogadores','treinadores','inscricoes') or public.is_admin()))
      or (col = 'chat' and public.is_admin()) $$;

-- ───────────────────────── Row level security ─────────────────────────
alter table public.profiles enable row level security;
alter table public.docs     enable row level security;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select
  using (id = auth.uid() or public.is_staff());
-- Profiles are only written by the "invite" Edge Function (service role) or by SQL. No client writes.

drop policy if exists docs_read   on public.docs;
drop policy if exists docs_insert on public.docs;
drop policy if exists docs_update on public.docs;
drop policy if exists docs_delete on public.docs;
create policy docs_read   on public.docs for select using (public.can_read(collection));
create policy docs_insert on public.docs for insert with check (public.can_write(collection, id));
create policy docs_update on public.docs for update using (public.can_write(collection, id)) with check (public.can_write(collection, id));
create policy docs_delete on public.docs for delete using (public.can_delete(collection, id));

-- Firestore-style update(): merge top-level fields into an existing document (RLS applies).
create or replace function public.doc_update(p_path text, p_patch jsonb) returns void
language plpgsql security invoker set search_path = public as $$
begin
  update public.docs set data = data || coalesce(p_patch, '{}'::jsonb) where path = p_path;
  if not found then raise exception 'Document % not found', p_path using errcode = 'P0002'; end if;
end $$;

-- Coaches have no direct table access. These are the only things they can do.
create or replace function public.my_coach_id() returns text
language sql stable security definer set search_path = public as $$
  select treinador_id from public.profiles where id = auth.uid() and papel = 'coach' $$;

-- Coach view (admin only, read-only): an admin's dashboard opens the portal with the header x-coach-view =
-- a coach id (see the portal exactly as that coach does) or "g:M" / "g:F" (a men's / women's coach with nothing saved yet).
-- Only portal_me and portal_players use it; the portal's write functions keep using my_coach_id(), so an admin cannot act as a coach.
create or replace function public.portal_view_id() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_coach_id(),
    case when public.is_admin() then nullif(left(coalesce(current_setting('request.headers', true), '{}')::json->>'x-coach-view', 40), '') end) $$;

-- The coach's own record, only the fields the portal needs (no internal notes or contact history).
create or replace function public.portal_me() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cid text := public.portal_view_id(); d jsonb;
begin
  if cid is null then raise exception 'Not a coach account' using errcode = '42501'; end if;
  if cid like 'g:%' then
    return jsonb_build_object('id', 'preview', 'nome', 'Coach view', 'universidade', 'Preview', 'genero', substr(cid, 3), 'shortlist', '[]'::jsonb, 'pedidosPortal', '[]'::jsonb);
  end if;
  select data into d from public.docs where path = 'treinadores/' || cid;
  if d is null then return null; end if;
  return jsonb_build_object('id', cid) || jsonb_strip_nulls(jsonb_build_object(
    'nome', d->'nome', 'universidade', d->'universidade', 'genero', d->'genero', 'telefone', d->'telefone',
    'shortlist', coalesce(d->'shortlist','[]'::jsonb),
    'pedidosPortal', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                                 'j', r->'j', 'd', r->'d', 'ligarAte', r->'ligarAte',
                                 'estado', coalesce(r->'estado', '"new"'::jsonb), 'estadoEm', r->'estadoEm', 'emailEm', r->'emailEm')))
                               from jsonb_array_elements(case when jsonb_typeof(d->'pedidosPortal')='array' then d->'pedidosPortal' else '[]'::jsonb end) r), '[]'::jsonb)));
end $$;

-- Players as coaches see them: public profile fields only (no documents, contacts, full-game video or notes).
create or replace function public.portal_players() returns setof jsonb
language plpgsql stable security definer set search_path = public as $$
declare cid text := public.portal_view_id(); g text;
begin
  if cid is null then raise exception 'Not a coach account' using errcode = '42501'; end if;
  if cid like 'g:%' then g := substr(cid, 3);
  else select coalesce(data->>'genero','M') into g from public.docs where path = 'treinadores/' || cid; end if;
  return query
    select jsonb_build_object('id', d.id) || (
      select coalesce(jsonb_object_agg(k, d.data->k), '{}'::jsonb)
      from unnest(array['nome','foto','fotoPos','posicao','posicao2','genero','nacionalidade','nascimento','altura','envergadura','peso',
                        'clube','liga','selecao','pts','reb','ast','jogos','fgp','tpp','ingles','inglesProva','engTest','engScore',
                        'anoEntrada','semestre','video','videosExtra']) k
      where d.data ? k)
      -- full game links never reach coaches: only how many there are (they come in the emailed PDF)
      || jsonb_build_object('nFull', case when jsonb_typeof(d.data->'fullGames') = 'array' then jsonb_array_length(d.data->'fullGames')
                                          when coalesce(d.data->>'videoFull','') <> '' then 1 else 0 end)
    from public.docs d
    where d.collection = 'jogadores' and coalesce(d.data->>'nome','') <> '' and coalesce(d.data->>'genero','M') = coalesce(g,'M');
end $$;

create or replace function public.portal_set_shortlist(p_ids text[]) returns void
language plpgsql security definer set search_path = public as $$
declare cid text := public.my_coach_id();
begin
  if cid is null then raise exception 'Not a coach account' using errcode = '42501'; end if;
  update public.docs set data = data || jsonb_build_object('shortlist', to_jsonb(coalesce(p_ids[1:50], '{}'::text[])))
   where path = 'treinadores/' || cid;
end $$;

-- "Send me the info & call me": records the request + a contact-log entry for the staff, clears the shortlist.
create or replace function public.portal_request(p_ids text[], p_telefone text, p_hora text) returns text
language plpgsql security definer set search_path = public as $$
declare cid text := public.my_coach_id(); d jsonb; agora text := to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
        due date := current_date; n int := 0; lote text := 'l' || floor(extract(epoch from now())*1000)::bigint;
        ids text[]; nomes text; reqs jsonb; hist jsonb;
begin
  if cid is null then raise exception 'Not a coach account' using errcode = '42501'; end if;
  p_telefone := left(trim(coalesce(p_telefone,'')), 40); p_hora := left(trim(coalesce(p_hora,'')), 120);
  if p_telefone = '' then raise exception 'Phone number is required' using errcode = '22023'; end if;
  select array_agg(x) into ids from (select distinct unnest(p_ids[1:50]) x) s
   where exists (select 1 from public.docs where path = 'jogadores/' || x);
  if ids is null then raise exception 'No valid players' using errcode = '22023'; end if;
  while n < 2 loop due := due + 1; if extract(isodow from due) < 6 then n := n + 1; end if; end loop;  -- 2 business days
  select data into d from public.docs where path = 'treinadores/' || cid for update;
  select string_agg(data->>'nome', ', ') into nomes from public.docs where path = any (select 'jogadores/' || unnest(ids));
  reqs := case when jsonb_typeof(d->'pedidosPortal')='array' then d->'pedidosPortal' else '[]'::jsonb end
       || (select jsonb_agg(jsonb_build_object('j',x,'d',agora,'estado','new','lote',lote,'ligarAte',due::text,'telefone',p_telefone,'hora',p_hora)) from unnest(ids) x);
  hist := case when jsonb_typeof(d->'historico')='array' then d->'historico' else '[]'::jsonb end
       || jsonb_build_array(jsonb_build_object('id','p'||lote,'tipo','Portal request','data',current_date::text,
            'nota','Info + call requested in the Coach Portal for '||cardinality(ids)||case when cardinality(ids)=1 then ' player: ' else ' players: ' end
                   ||coalesce(nomes,'')||' · phone '||p_telefone||case when p_hora<>'' then ' · '||p_hora else '' end,
            'por','','proximo',due::text,'proximaAcao','Call','criado',agora));
  update public.docs set data = data || jsonb_build_object('pedidosPortal',reqs,'historico',hist,'shortlist','[]'::jsonb,
         'telefone', coalesce(nullif(d->>'telefone',''), p_telefone), 'atualizado', agora)
   where path = 'treinadores/' || cid;
  return due::text;
end $$;

-- ───────────────────────── Public sign-up forms (front page) ─────────────────────────
-- Anyone may call this (no login). It only ever inserts into "inscricoes"; staff review each one in the dashboard
-- and choose "Add as coach / Add as player", so nothing from the public reaches the Coach Portal on its own.
drop function if exists public.public_signup(text, jsonb);
create function public.public_signup(p_tipo text, p_dados jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  campos text[] := case p_tipo
    when 'coach'  then array['nome','cargo','universidade','divisao','genero','telefone','email']
    when 'player' then array['nome','nascimento','posicao','altura','genero','nacionalidade','clube','video','email','telefone','emailPais'] end;
  d jsonb := '{}'::jsonb; k text; v text; em text;
  agora text := to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if campos is null or jsonb_typeof(p_dados) <> 'object' then raise exception 'Invalid form' using errcode = '22023'; end if;
  if coalesce(p_dados->>'website','') <> '' then return ''; end if;         -- bots fill the hidden field
  foreach k in array campos loop
    v := left(trim(coalesce(p_dados->>k, '')), 300);
    if v <> '' then d := d || jsonb_build_object(k, v); end if;
  end loop;
  em := lower(coalesce(d->>'email',''));
  if coalesce(d->>'nome','') = '' or em !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'Name and a valid email are required' using errcode = '22023'; end if;
  if (select count(*) from public.docs where collection = 'inscricoes' and lower(data->>'email') = em and updated_at > now() - interval '1 day') >= 2
    then raise exception 'already received' using errcode = '22023'; end if;
  if (select count(*) from public.docs where collection = 'inscricoes' and updated_at > now() - interval '10 minutes') >= 30
    then raise exception 'too many requests' using errcode = '22023'; end if;
  k := 'i' || floor(extract(epoch from clock_timestamp())*1000)::bigint || substr(md5(random()::text), 1, 6);
  insert into public.docs (path, collection, id, data)
  values ('inscricoes/' || k, 'inscricoes', k, d || jsonb_build_object('tipo', p_tipo, 'email', em, 'estado', 'new', 'criado', agora, 'consentimento', agora));
  return k;                                                                 -- id for the signup-notify emails
end $$;
revoke all on function public.public_signup(text, jsonb) from public;
grant execute on function public.public_signup(text, jsonb) to anon, authenticated;

-- signup-notify Edge Function (service role only): marks a fresh sign-up as emailed, once, and returns it.
create or replace function public.signup_claim_mail(p_id text) returns jsonb
language sql security definer set search_path = public as $$
  update public.docs set data = data || jsonb_build_object('mailEm', to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
   where path = 'inscricoes/' || p_id and not (data ? 'mailEm')
     and (data->>'criado')::timestamptz > now() - interval '15 minutes'
  returning data $$;
revoke all on function public.signup_claim_mail(text) from public, anon, authenticated;
grant execute on function public.signup_claim_mail(text) to service_role;

-- Used by the Edge Function (service role only) to find an existing login by email.
create or replace function public.user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1 $$;

-- ───────────────────────── Grants ─────────────────────────
revoke all on function public.user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.user_id_by_email(text) to service_role;
revoke all on function public.portal_me(), public.portal_players(), public.portal_set_shortlist(text[]), public.portal_request(text[],text,text), public.doc_update(text,jsonb) from public, anon;
grant execute on function public.portal_me(), public.portal_players(), public.portal_set_shortlist(text[]), public.portal_request(text[],text,text), public.doc_update(text,jsonb) to authenticated;
grant execute on function public.doc_update(text,jsonb) to service_role;
grant all on public.docs, public.profiles to service_role;
revoke all on public.docs, public.profiles from anon;
grant select, insert, update, delete on public.docs to authenticated;
grant select on public.profiles to authenticated;
-- Internal helpers: only signed-in users (for the access rules); my_coach_id only via the portal functions.
revoke all on function public.is_staff(), public.is_admin(), public.my_coach_id(), public.can_read(text), public.can_write(text,text), public.can_delete(text,text) from public, anon;
grant execute on function public.is_staff(), public.is_admin(), public.can_read(text), public.can_write(text,text), public.can_delete(text,text) to authenticated;
revoke all on function public.my_coach_id() from authenticated;
revoke all on function public.portal_view_id() from public, anon, authenticated;

-- ───────────────────────── Realtime (live updates in the dashboard) ─────────────────────────
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'docs') then
    execute 'alter publication supabase_realtime add table public.docs';
  end if;
end $$;

-- ───────────────────────── Storage (player photos) ─────────────────────────
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('fotos', 'fotos', true, 10485760, array['image/jpeg','image/png','image/webp','image/gif'])
    on conflict (id) do nothing;
    execute 'drop policy if exists fotos_staff_insert on storage.objects';
    execute 'drop policy if exists fotos_staff_update on storage.objects';
    execute 'drop policy if exists fotos_staff_delete on storage.objects';
    execute $p$create policy fotos_staff_insert on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and public.is_staff())$p$;
    execute $p$create policy fotos_staff_update on storage.objects for update to authenticated using (bucket_id = 'fotos' and public.is_staff())$p$;
    execute $p$create policy fotos_staff_delete on storage.objects for delete to authenticated using (bucket_id = 'fotos' and public.is_staff())$p$;
  end if;
end $$;
-- ───────────────────────── Storage (team documents: manuals, agreement, contracts) ─────────────────────────
-- Private bucket: staff read through short-lived signed URLs; only admins upload or delete.
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('documentos', 'documentos', false, 26214400, array['application/pdf','application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-powerpoint','application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'image/jpeg','image/png'])
    on conflict (id) do update set public = false;
    execute 'drop policy if exists documentos_staff_read on storage.objects';
    execute 'drop policy if exists documentos_admin_insert on storage.objects';
    execute 'drop policy if exists documentos_admin_delete on storage.objects';
    execute $p$create policy documentos_staff_read on storage.objects for select to authenticated using (bucket_id = 'documentos' and public.is_staff() and (name not like 'admin/%' or public.is_admin()))$p$;
    execute $p$create policy documentos_admin_insert on storage.objects for insert to authenticated with check (bucket_id = 'documentos' and public.is_admin())$p$;
    execute $p$create policy documentos_admin_delete on storage.objects for delete to authenticated using (bucket_id = 'documentos' and public.is_admin())$p$;
  end if;
end $$;
