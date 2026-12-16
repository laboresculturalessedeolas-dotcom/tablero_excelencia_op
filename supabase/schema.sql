-- =====================================================================
-- Tablero de Resultados · Labores Culturales (Flores El Trigal)
-- Esquema de base de datos para Supabase (Postgres).
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO este archivo → Run.
-- Es seguro volver a ejecutarlo solo en un proyecto vacío (crea las tablas).
--
-- Seguridad: todas las tablas tienen RLS (reglas por fila) activada.
--   lector  → solo consulta
--   editor  → consulta y registra datos
--   admin   → igual que editor + gestiona usuarios (desde la función admin-usuarios)
-- Un usuario desactivado (activo = false) no puede leer ni escribir nada.
-- =====================================================================

-- ---------- Perfiles (rol de cada usuario) ----------
create table public.perfiles (
  id      uuid primary key references auth.users (id) on delete cascade,
  usuario text not null unique check (usuario ~ '^[a-z0-9._-]{3,32}$'),
  nombre  text not null check (char_length(btrim(nombre)) between 1 and 100),
  rol     text not null check (rol in ('admin', 'editor', 'lector')),
  activo  boolean not null default true,
  creado  timestamptz not null default now()
);

-- Rol del usuario que hace la consulta (null si no tiene perfil o está desactivado).
create or replace function public.rol_actual()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select rol from public.perfiles where id = auth.uid() and activo
$$;

revoke all on function public.rol_actual() from public;
grant execute on function public.rol_actual() to authenticated;

-- ---------- Registros diarios (uno por fecha y área) ----------
create table public.registros (
  fecha       date not null check (fecha between date '2020-01-01' and date '2100-12-31'),
  area        text not null check (area in ('dxz','desmalece','ruscus','poz','coquito','tutorado','stomp','malla','luces','b9')),
  accidentes  numeric check (accidentes  between 0 and 10000000),
  dias_sin    numeric check (dias_sin    between 0 and 10000000),
  programados numeric check (programados between 0 and 10000000),
  presentes   numeric check (presentes   between 0 and 10000000),
  calidad     numeric check (calidad     between 0 and 10000000),
  prod_a      numeric check (prod_a      between 0 and 10000000),  -- rendimiento en la unidad del área
  actualizado_por text,
  actualizado     timestamptz not null default now(),
  primary key (fecha, area)
);

-- ---------- Datos semanales (permanencia y ejecución), uno por semana y área ----------
-- «semana» es el LUNES de la semana; el dato se aplica de lunes a domingo.
create table public.semanas (
  semana      date not null check (semana between date '2020-01-01' and date '2100-12-31'
                                   and extract(isodow from semana) = 1),
  area        text not null check (area in ('dxz','desmalece','ruscus','poz','coquito','tutorado','stomp','malla','luces','b9')),
  permanencia numeric check (permanencia between 0 and 100),
  ejec_horas  numeric check (ejec_horas  between 0 and 10000),
  ejec_costo  numeric check (ejec_costo  between 0 and 10000),
  ejec_prod   numeric check (ejec_prod   between 0 and 10000),
  actualizado_por text,
  actualizado     timestamptz not null default now(),
  primary key (semana, area),
  check (num_nonnulls(permanencia, ejec_horas, ejec_costo, ejec_prod) >= 1)
);

-- ---------- Planes de acción ----------
create table public.acciones (
  id          bigint generated always as identity primary key,
  indicador   text not null check (indicador in ('Seguridad','Presentismo','Buena permanencia','Calidad','Productividad','Costo')),
  area        text not null default '' check (area = '' or area in ('dxz','desmalece','ruscus','poz','coquito','tutorado','stomp','malla','luces','b9')),
  hallazgo    text not null check (char_length(btrim(hallazgo)) between 1 and 1000),
  causa       text not null default '' check (char_length(causa) <= 1000),
  accion      text not null check (char_length(btrim(accion)) between 1 and 1000),
  responsable text not null default '' check (char_length(responsable) <= 200),
  compromiso  date check (compromiso is null or compromiso between date '2020-01-01' and date '2100-12-31'),
  estado      text not null default 'Pendiente' check (estado in ('Pendiente','En proceso','Cerrado')),
  creado_por  text,
  creado      timestamptz not null default now(),
  actualizado_por text,
  actualizado     timestamptz not null default now()
);

-- ---------- Quién y cuándo modificó (lo pone la base, no la página) ----------
create or replace function public.sellar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.actualizado := now();
  new.actualizado_por := (select usuario from public.perfiles where id = auth.uid());
  return new;
end
$$;

create or replace function public.sellar_accion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare quien text;
begin
  select usuario into quien from public.perfiles where id = auth.uid();
  if tg_op = 'INSERT' then
    new.creado := now();
    new.creado_por := quien;
  else
    new.creado := old.creado;
    new.creado_por := old.creado_por;
  end if;
  new.actualizado := now();
  new.actualizado_por := quien;
  return new;
end
$$;

create trigger registros_sellar before insert or update on public.registros
  for each row execute function public.sellar();
create trigger semanas_sellar before insert or update on public.semanas
  for each row execute function public.sellar();
create trigger acciones_sellar before insert or update on public.acciones
  for each row execute function public.sellar_accion();

-- ---------- Reglas por fila (RLS) ----------
alter table public.perfiles  enable row level security;
alter table public.registros enable row level security;
alter table public.semanas   enable row level security;
alter table public.acciones  enable row level security;

-- Perfiles: cada quien ve el suyo; el admin ve todos. Nadie escribe desde la página
-- (crear/cambiar usuarios se hace solo con la función admin-usuarios).
create policy perfiles_ver on public.perfiles
  for select to authenticated
  using (id = auth.uid() or public.rol_actual() = 'admin');

-- Datos: ver = cualquier usuario activo; escribir = editor o admin.
create policy registros_ver on public.registros
  for select to authenticated using (public.rol_actual() is not null);
create policy registros_insertar on public.registros
  for insert to authenticated with check (public.rol_actual() in ('admin','editor'));
create policy registros_actualizar on public.registros
  for update to authenticated
  using (public.rol_actual() in ('admin','editor'))
  with check (public.rol_actual() in ('admin','editor'));
create policy registros_borrar on public.registros
  for delete to authenticated using (public.rol_actual() in ('admin','editor'));

create policy semanas_ver on public.semanas
  for select to authenticated using (public.rol_actual() is not null);
create policy semanas_insertar on public.semanas
  for insert to authenticated with check (public.rol_actual() in ('admin','editor'));
create policy semanas_actualizar on public.semanas
  for update to authenticated
  using (public.rol_actual() in ('admin','editor'))
  with check (public.rol_actual() in ('admin','editor'));
create policy semanas_borrar on public.semanas
  for delete to authenticated using (public.rol_actual() in ('admin','editor'));

create policy acciones_ver on public.acciones
  for select to authenticated using (public.rol_actual() is not null);
create policy acciones_insertar on public.acciones
  for insert to authenticated with check (public.rol_actual() in ('admin','editor'));
create policy acciones_actualizar on public.acciones
  for update to authenticated
  using (public.rol_actual() in ('admin','editor'))
  with check (public.rol_actual() in ('admin','editor'));
create policy acciones_borrar on public.acciones
  for delete to authenticated using (public.rol_actual() in ('admin','editor'));

-- ---------- Permisos de la API ----------
-- Sin sesión (anon) no se puede tocar nada; con sesión, lo que permitan las reglas RLS.
revoke all on public.perfiles, public.registros, public.semanas, public.acciones from anon;
grant select on public.perfiles to authenticated;
grant select, insert, update, delete on public.registros, public.semanas, public.acciones to authenticated;
-- La función admin-usuarios usa la clave service_role: en proyectos nuevos hay que concederle los permisos.
grant select, insert, update, delete on public.perfiles, public.registros, public.semanas, public.acciones to service_role;
grant usage, select on all sequences in schema public to service_role;

-- =====================================================================
-- PRIMER ADMINISTRADOR (ejecutar DESPUÉS de crear el usuario en
-- Authentication → Users → Add user, con correo franz@tablero.local
-- y marcando «Auto Confirm User»). Cambie «franz» y el nombre si hace falta:
--
-- insert into public.perfiles (id, usuario, nombre, rol)
-- select id, 'franz', 'Franz Betancur Rodas', 'admin'
-- from auth.users where email = 'franz@tablero.local';
-- =====================================================================
