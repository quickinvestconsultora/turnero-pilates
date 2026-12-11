-- Correr UNA vez en Supabase (SQL Editor > New query > pegar todo > Run).
-- Máximo de clases por semana para cada clienta: se carga en su ficha y, si ya lo completó,
-- tiene que cancelar una clase de esa semana para reservar otra.
-- Mientras no se cargue un número, la clienta no tiene máximo. Ya está incluido en schema.sql.

begin;

-- Máximo de clases por semana de cada clienta (lo carga el estudio en su ficha). Null = sin máximo.
alter table public.perfiles
  add column if not exists clases_por_semana smallint
  check (clases_por_semana between 1 and 14);

-- --- Máximo de clases por semana ---------------------------------------------
-- ¿Anotarse en este turno la haría pasar de sus clases semanales? Cuentan las clases en que
-- está anotada o en lista de espera en esa semana (de lunes a domingo), hayan pasado o no.
-- No cuentan las que canceló ella ni las que canceló el estudio. Interna.
create or replace function public.supera_clases_semana(p_alumna uuid, p_turno uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_max   int;
  v_fecha date;
  v_n     int;
begin
  select clases_por_semana into v_max from public.perfiles where id = p_alumna and rol = 'alumno';
  if v_max is null then
    return false;
  end if;
  -- El tope es por MES: las clases por semana de su plan por 4 (2 por semana = 8 por mes, 3 = 12),
  -- que puede repartir en las semanas como quiera.
  v_max := v_max * 4;

  select fecha into v_fecha from public.turnos where id = p_turno;

  select count(*) into v_n
  from public.reservas r
  join public.turnos t on t.id = r.turno_id
  where r.alumno_id = p_alumna
    and r.turno_id <> p_turno
    and r.estado in ('reservada', 'lista_espera')
    and not t.cancelado
    and date_trunc('month', t.fecha) = date_trunc('month', v_fecha);

  return v_n >= v_max;
end;
$$;

-- Frena a la clienta que quiere anotarse de más: primero tiene que cancelar una clase de esa
-- semana. Al estudio no lo frena, por si quiere darle una clase extra.
create or replace function public.trg_limite_semanal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is distinct from new.alumno_id or new.estado not in ('reservada', 'lista_espera') then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.estado in ('reservada', 'lista_espera') then
    return new; -- ya ocupaba una clase de esa semana
  end if;

  -- Dos reservas de la misma clienta a la vez se cuentan de a una.
  perform pg_advisory_xact_lock(hashtextextended(new.alumno_id::text, 0));
  if public.supera_clases_semana(new.alumno_id, new.turno_id) then
    raise exception 'LIMITE_SEMANAL';
  end if;
  return new;
end;
$$;

drop trigger if exists limite_semanal on public.reservas;
create trigger limite_semanal
  before insert or update of estado on public.reservas
  for each row execute function public.trg_limite_semanal();

revoke execute on function public.supera_clases_semana(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.trg_limite_semanal() from public, anon, authenticated;

create or replace function public.proteger_rol_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Solo frenamos el cambio si viene de un usuario logueado que no es staff
  -- (o sea, desde la app). Con auth.uid() nulo —SQL Editor, service_role—
  -- dejamos pasar el cambio: así se puede nombrar al primer staff.
  if auth.uid() is not null and not public.es_staff() then
    if new.rol is distinct from old.rol then
      new.rol := old.rol;
    end if;
    if new.estado_cuenta is distinct from old.estado_cuenta then
      new.estado_cuenta := old.estado_cuenta;
    end if;
    if new.al_dia_hasta is distinct from old.al_dia_hasta then
      new.al_dia_hasta := old.al_dia_hasta;
    end if;
    new.codigo_referido := old.codigo_referido;
    new.referida_por := old.referida_por;
    new.referido_beneficio_en := old.referido_beneficio_en;
    new.desactivada_en := old.desactivada_en;
    new.desactivada_motivo := old.desactivada_motivo;
    new.clases_por_semana := old.clases_por_semana;
  end if;
  return new;
end;
$$;

create or replace function public.reservar_serie(p_turno_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref            public.turnos;
  v_rol            text;
  v_estado_cuenta  text;
  v_hasta          date;
  v_ahora          timestamp := (now() at time zone 'America/Argentina/Buenos_Aires');
  t                public.turnos;
  v_estado_actual  text;
  v_reservadas     int := 0;
  v_ya             int := 0;
  v_sin_lugar      date[] := '{}';
  v_sin_cobertura  date[] := '{}';
  v_sin_semana     date[] := '{}';
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión.';
  end if;

  select * into v_ref from public.turnos where id = p_turno_id;
  if not found then
    raise exception 'El turno no existe.';
  end if;
  if v_ref.plantilla_id is null then
    raise exception 'Este turno no es parte de un turno fijo.';
  end if;
  if not exists (select 1 from public.plantillas_turno where id = v_ref.plantilla_id and activa) then
    raise exception 'Ese horario ya no está disponible.';
  end if;

  select rol, estado_cuenta, al_dia_hasta into v_rol, v_estado_cuenta, v_hasta
  from public.perfiles where id = auth.uid();

  if v_rol <> 'alumno' then
    raise exception 'Solo las alumnas pueden reservar turnos.';
  end if;
  if exists (select 1 from public.perfiles where id = auth.uid() and desactivada_en is not null) then
    raise exception 'Tu cuenta está desactivada. Escribile al estudio para reactivarla.';
  end if;
  if public.pago_obligatorio() and (v_estado_cuenta <> 'al_dia' or v_hasta is null or v_hasta < v_ahora::date) then
    raise exception 'PAGO_REQUERIDO';
  end if;

  for t in
    select * from public.turnos
    where plantilla_id = v_ref.plantilla_id
      and not cancelado
      and date_trunc('month', fecha) = date_trunc('month', v_ref.fecha)
      and (fecha + hora) >= v_ahora
    order by fecha, hora
    for update
  loop
    select estado into v_estado_actual
    from public.reservas
    where turno_id = t.id and alumno_id = auth.uid();

    if v_estado_actual in ('reservada', 'lista_espera') then
      v_ya := v_ya + 1;
    elsif public.pago_obligatorio() and t.fecha > v_hasta then
      v_sin_cobertura := v_sin_cobertura || t.fecha;
    elsif public.ocupados_turno(t.id) >= t.cupo then
      v_sin_lugar := v_sin_lugar || t.fecha;
    elsif public.supera_clases_semana(auth.uid(), t.id) then
      v_sin_semana := v_sin_semana || t.fecha;
    else
      insert into public.reservas (turno_id, alumno_id, estado)
      values (t.id, auth.uid(), 'reservada')
      on conflict (turno_id, alumno_id)
        do update set estado = 'reservada', creado_en = now();
      v_reservadas := v_reservadas + 1;
    end if;
  end loop;

  return json_build_object(
    'reservadas', v_reservadas,
    'ya_anotada', v_ya,
    'sin_lugar', to_json(v_sin_lugar),
    'sin_cobertura', to_json(v_sin_cobertura),
    'sin_semana', to_json(v_sin_semana)
  );
end;
$$;

create or replace function public.asignar_fijas(p_alumna uuid default null, p_turno uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r       record;
  v_n     integer := 0;
  v_ahora timestamp := now() at time zone 'America/Argentina/Buenos_Aires';
  v_cupo  integer;
begin
  for r in
    select t.id as turno_id, f.alumna_id
    from public.inscripciones_fijas f
    join public.plantillas_turno pl on pl.id = f.plantilla_id and pl.activa
    join public.turnos t on t.plantilla_id = f.plantilla_id
    join public.perfiles p on p.id = f.alumna_id
    where (p_alumna is null or f.alumna_id = p_alumna)
      and (p_turno is null or t.id = p_turno)
      and not t.cancelado
      and (t.fecha + t.hora) >= v_ahora
      and p.rol = 'alumno'
      and p.desactivada_en is null
      and (
        not public.pago_obligatorio()
        or (p.estado_cuenta = 'al_dia' and (p.al_dia_hasta is null or t.fecha <= p.al_dia_hasta))
      )
      and not exists (
        select 1 from public.reservas x
        where x.turno_id = t.id and x.alumno_id = f.alumna_id
      )
    order by t.fecha, t.hora, f.creada_en
  loop
    begin
      select cupo into v_cupo from public.turnos where id = r.turno_id for update;
      if public.ocupados_turno(r.turno_id) < v_cupo
         and not public.supera_clases_semana(r.alumna_id, r.turno_id) then
        insert into public.reservas (turno_id, alumno_id, estado)
        values (r.turno_id, r.alumna_id, 'reservada')
        on conflict (turno_id, alumno_id) do nothing;
        if found then
          v_n := v_n + 1;
        end if;
      end if;
    exception when others then
      null; -- un problema con una reserva no frena a las demás
    end;
  end loop;

  return v_n;
end;
$$;

create or replace function public.fijar_alumna(p_alumna_id uuid, p_plantilla_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_perfil public.perfiles;
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión.';
  end if;
  if not (
    public.es_staff()
    or auth.uid() = p_alumna_id
    or (public.es_instructora() and exists (
      select 1 from public.plantillas_turno pl
      where pl.id = p_plantilla_id and pl.instructora_id = auth.uid()
    ))
  ) then
    raise exception 'No tenés permiso para hacer esto.';
  end if;

  select * into v_perfil from public.perfiles where id = p_alumna_id and rol = 'alumno';
  if not found then
    raise exception 'No encontramos a esa alumna.';
  end if;
  if v_perfil.desactivada_en is not null then
    raise exception 'La alumna está desactivada.';
  end if;
  if not exists (select 1 from public.plantillas_turno where id = p_plantilla_id and activa) then
    raise exception 'Ese turno fijo no existe o está desactivado.';
  end if;

  if public.pago_obligatorio() and auth.uid() = p_alumna_id and not public.es_staff() then
    if v_perfil.estado_cuenta <> 'al_dia'
       or (v_perfil.al_dia_hasta is not null and v_perfil.al_dia_hasta < v_hoy) then
      raise exception 'PAGO_REQUERIDO';
    end if;
  end if;

  -- Ella no puede tener más horarios fijos que clases por semana.
  if auth.uid() = p_alumna_id
     and not exists (
       select 1 from public.inscripciones_fijas
       where alumna_id = p_alumna_id and plantilla_id = p_plantilla_id
     )
     and (
       select count(*) from public.inscripciones_fijas f
       join public.plantillas_turno pl on pl.id = f.plantilla_id and pl.activa
       where f.alumna_id = p_alumna_id
     ) >= v_perfil.clases_por_semana then
    raise exception 'Ya tenés % horario(s) fijo(s), el máximo de tu plan. Para quedarte fija en este, primero dejá uno.', v_perfil.clases_por_semana;
  end if;

  insert into public.inscripciones_fijas (alumna_id, plantilla_id)
  values (p_alumna_id, p_plantilla_id)
  on conflict do nothing;

  return public.asignar_fijas(p_alumna_id, null);
end;
$$;

-- Que la app vea la columna nueva enseguida.
notify pgrst, 'reload schema';

commit;
