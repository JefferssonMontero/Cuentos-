-- Ikigai ♡ - Estado/sincronización
-- Ejecuta esto en Supabase (SQL Editor). CAMBIA el PIN antes de ejecutar.

create table if not exists public.ikigai_state (
  id text primary key,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.ikigai_state (id, state)
values ('main', '{}'::jsonb)
on conflict (id) do nothing;

alter table public.ikigai_state enable row level security;

drop policy if exists "ikigai_read" on public.ikigai_state;
create policy "ikigai_read" on public.ikigai_state
for select using (true);

-- Guardado seguro: solo con PIN
create or replace function public.ikigai_save_state(p_pin text, p_state jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  owner_pin text := 'CAMBIA_ESTE_PIN'; -- <-- CAMBIA ESTO por tu PIN secreto
begin
  if p_pin is distinct from owner_pin then
    raise exception 'PIN incorrecto';
  end if;

  insert into public.ikigai_state (id, state, updated_at)
  values ('main', p_state, now())
  on conflict (id) do update
    set state = excluded.state,
        updated_at = now();
end;
$$;

grant execute on function public.ikigai_save_state(text, jsonb) to anon;
grant select on public.ikigai_state to anon;

-- IMPORTANTE: habilita Realtime para la tabla ikigai_state en el Dashboard:
-- Database -> Publications/Replication -> agrega public.ikigai_state