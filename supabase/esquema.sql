-- Ikigai: cuentas, contenido privado, fotos y notificaciones
create schema if not exists privado;
revoke all on schema privado from anon;
grant usage on schema privado to authenticated;

create table public.perfiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  rol text not null unique check (rol in ('admin','lectora')),  -- una sola persona por rol
  nombre text not null default '' check (length(nombre) <= 60),
  visto_en timestamptz not null default now()
);
create table privado.codigos (hash text primary key, rol text not null, usado_por uuid);

create function privado.rol() returns text language sql stable security definer set search_path = '' as
$$ select rol from public.perfiles where user_id = auth.uid() $$;

create function public.canjear_codigo(p_codigo text, p_nombre text) returns text
language plpgsql security definer set search_path = '' as $$
declare c privado.codigos;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  select * into c from privado.codigos
    where hash = encode(sha256(convert_to(upper(trim(p_codigo)), 'utf8')), 'hex') and usado_por is null for update;
  if not found then raise exception 'Código no válido o ya usado'; end if;
  insert into public.perfiles (user_id, rol, nombre) values (auth.uid(), c.rol, left(trim(p_nombre), 60));
  update privado.codigos set usado_por = auth.uid() where hash = c.hash;
  return c.rol;
end $$;

create table public.poemas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(titulo) between 1 and 120),
  cuerpo text not null default '' check (length(cuerpo) <= 20000),
  fecha date not null default current_date,
  estado text not null default 'borrador' check (estado in ('borrador','publicado')),
  publicado_en timestamptz,
  actualizado timestamptz not null default now()
);
create table public.fotos (
  id uuid primary key default gen_random_uuid(),
  ruta text not null unique,
  miniatura text not null,
  titulo text not null default '' check (length(titulo) <= 120),
  descripcion text not null default '' check (length(descripcion) <= 2000),
  album text not null default '' check (length(album) <= 60),
  fecha date not null default current_date,
  publicado_en timestamptz not null default now()
);
create table public.momentos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('sorpresa','dedicatoria','historia')),
  titulo text not null default '' check (length(titulo) <= 120),
  texto text not null check (length(texto) between 1 and 3000),
  fecha date not null default current_date
);
create table public.ajustes (
  id int primary key default 1 check (id = 1),
  fecha_especial date,
  mensaje text not null default 'Este es un pequeño lugar hecho solo para ti.' check (length(mensaje) <= 500)
);
insert into public.ajustes (id) values (1);
create table public.favoritos (
  user_id uuid not null default auth.uid() references public.perfiles(user_id) on delete cascade,
  poema_id uuid not null references public.poemas(id) on delete cascade,
  primary key (user_id, poema_id)
);
-- El teléfono solo lo escribe el servidor, después de verificar el código
create table public.telefonos (
  user_id uuid primary key references public.perfiles(user_id) on delete cascade,
  numero text not null,
  canal text not null default 'sms' check (canal in ('sms','whatsapp')),
  verificado_en timestamptz not null default now(),
  consentimiento_en timestamptz not null default now(),
  activo boolean not null default true
);
create table public.envios (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('poema','foto')),
  ref_id uuid not null,
  user_id uuid not null references public.perfiles(user_id) on delete cascade,
  estado text not null default 'enviando',
  detalle text not null default '',
  creado timestamptz not null default now(),
  unique (tipo, ref_id, user_id)   -- nunca dos avisos del mismo contenido
);

do $$ declare t text; begin
  foreach t in array array['perfiles','poemas','fotos','momentos','ajustes','favoritos','telefonos','envios'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

create policy ver_perfiles on public.perfiles for select to authenticated using (user_id = auth.uid() or privado.rol() = 'admin');
create policy marcar_visto on public.perfiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update, delete on public.perfiles from authenticated;
grant update (visto_en) on public.perfiles to authenticated;

create policy leer_poemas on public.poemas for select to authenticated
  using (privado.rol() = 'admin' or (privado.rol() = 'lectora' and estado = 'publicado'));
create policy admin_poemas on public.poemas for all to authenticated using (privado.rol() = 'admin') with check (privado.rol() = 'admin');
create policy leer_fotos on public.fotos for select to authenticated using (privado.rol() is not null);
create policy admin_fotos on public.fotos for all to authenticated using (privado.rol() = 'admin') with check (privado.rol() = 'admin');
create policy leer_momentos on public.momentos for select to authenticated using (privado.rol() is not null);
create policy admin_momentos on public.momentos for all to authenticated using (privado.rol() = 'admin') with check (privado.rol() = 'admin');
create policy leer_ajustes on public.ajustes for select to authenticated using (privado.rol() is not null);
create policy admin_ajustes on public.ajustes for update to authenticated using (privado.rol() = 'admin') with check (privado.rol() = 'admin');
create policy mis_favoritos on public.favoritos for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and exists (select 1 from public.poemas p where p.id = poema_id));
create policy ver_telefono on public.telefonos for select to authenticated using (user_id = auth.uid());
create policy activar_telefono on public.telefonos for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy borrar_telefono on public.telefonos for delete to authenticated using (user_id = auth.uid());
revoke insert, update on public.telefonos from authenticated;
grant update (activo) on public.telefonos to authenticated;
create policy ver_envios on public.envios for select to authenticated using (privado.rol() = 'admin');
revoke insert, update, delete on public.envios from authenticated;

revoke execute on function public.canjear_codigo(text, text) from public, anon;
grant execute on function public.canjear_codigo(text, text) to authenticated;
revoke execute on function privado.rol() from public, anon;
grant execute on function privado.rol() to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recuerdos', 'recuerdos', false, 8388608, array['image/jpeg','image/webp','image/png']);
create policy recuerdos_ver on storage.objects for select to authenticated using (bucket_id = 'recuerdos' and privado.rol() is not null);
create policy recuerdos_subir on storage.objects for insert to authenticated with check (bucket_id = 'recuerdos' and privado.rol() = 'admin');
create policy recuerdos_borrar on storage.objects for delete to authenticated using (bucket_id = 'recuerdos' and privado.rol() = 'admin');

alter publication supabase_realtime add table public.poemas, public.fotos, public.momentos, public.ajustes;

-- La tabla anterior (ikigai_state) se conserva, pero ya nadie puede escribir en ella con PIN
revoke execute on function public.ikigai_save_state(text, jsonb) from public, anon, authenticated;

insert into public.momentos (tipo, titulo, texto) values
 ('sorpresa', 'Para ti', 'Eres una personita muy especial.'),
 ('sorpresa', 'Gracias', 'Gracias por existir y por hacer los días más bonitos.'),
 ('sorpresa', 'Recuerda', 'Cada vez que leas esto, recuerda que alguien piensa en ti con mucho cariño.');

-- Permisos de tabla (RLS decide qué filas; esto decide qué operaciones)
revoke all on public.perfiles, public.poemas, public.fotos, public.momentos, public.ajustes, public.favoritos, public.telefonos, public.envios from anon, authenticated;
grant select on public.perfiles, public.telefonos, public.envios to authenticated;
grant update (visto_en) on public.perfiles to authenticated;
grant select, insert, update, delete on public.poemas, public.fotos, public.momentos to authenticated;
grant select, update on public.ajustes to authenticated;
grant select, insert, delete on public.favoritos to authenticated;
grant update (activo), delete on public.telefonos to authenticated;
grant select, insert, update, delete on public.perfiles, public.poemas, public.fotos, public.momentos, public.ajustes, public.favoritos, public.telefonos, public.envios to service_role;
-- Los códigos de acceso se insertan aparte en privado.codigos (solo su huella sha256).

-- Enlace privado de la lectora (solo se guarda la huella sha256 de la llave)
create table public.enlaces (hash text primary key, creado timestamptz not null default now());
alter table public.enlaces enable row level security;
revoke all on public.enlaces from anon, authenticated;
grant select on public.enlaces to service_role;
alter table public.perfiles drop constraint perfiles_rol_key;
create unique index un_solo_admin on public.perfiles (rol) where rol = 'admin';
