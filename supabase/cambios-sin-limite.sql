-- Correr UNA vez en Supabase (SQL Editor > New query > pegar todo > Run).
-- 1) Saca el tope de 3 cambios por mes. Sigue valiendo lo de las 2 horas antes.
-- 2) Empieza a registrar los cambios que hace cada clienta, para verlos en su ficha.
-- Se puede volver a correr sin romper nada. Ya está incluido en schema.sql.

begin;

create or replace function public.cancelar_reserva(p_turno_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_turno         public.turnos;
  v_estado_previo text;
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión.';
  end if;

  -- Bloqueamos el turno para serializar la promoción de la lista de espera.
  select * into v_turno from public.turnos where id = p_turno_id for update;
  if not found then
    raise exception 'El turno no existe.';
  end if;

  select estado into v_estado_previo
  from public.reservas
  where turno_id = p_turno_id and alumno_id = auth.uid();

  if v_estado_previo is null or v_estado_previo not in ('reservada', 'lista_espera') then
    raise exception 'No tenías una reserva activa en ese turno.';
  end if;

  -- Un lugar confirmado se puede cancelar o cambiar hasta 2 horas antes
  -- (hora de Argentina: fecha+hora del turno son hora local, sin zona). La
  -- lista de espera se puede dejar siempre, porque no ocupa lugar. Si cambiás
  -- este margen, cambiá también HORAS_LIMITE_CANCELAR en src/servicios/turnos.ts.
  if v_estado_previo = 'reservada'
     and (v_turno.fecha + v_turno.hora) - interval '2 hours'
         < (now() at time zone 'America/Argentina/Buenos_Aires') then
    raise exception 'Ya no se puede cancelar: faltan menos de 2 horas para el turno. Escribile al estudio.';
  end if;

  -- Si liberó un lugar "de verdad", el trigger promover_lista_espera sube
  -- solo a la primera de la lista de espera.
  update public.reservas
    set estado = 'cancelada',
        cancelada_por_alumna = (v_estado_previo = 'reservada')
  where turno_id = p_turno_id and alumno_id = auth.uid();
end;
$$;

-- --- Cambios que hace cada clienta en sus turnos -----------------------------
-- La tabla reservas guarda solo cómo quedó cada turno; acá se anota cada movimiento que hace
-- la propia clienta (se anota o cancela), para verlo en su ficha. Lo que hace el estudio por
-- ella no cuenta. La ficha muestra solo el mes en curso.
create table if not exists public.cambios_turnos (
  id        uuid primary key default gen_random_uuid(),
  alumna_id uuid not null references public.perfiles (id) on delete cascade,
  accion    text not null check (accion in ('reservo', 'cancelo')),
  -- Copia del turno: si después se borra, el movimiento se sigue viendo.
  fecha     date not null,
  hora      time not null,
  creado_en timestamptz not null default now()
);

create index if not exists cambios_turnos_alumna_idx on public.cambios_turnos (alumna_id, creado_en desc);

alter table public.cambios_turnos enable row level security;

-- Solo lo lee el estudio; escribe únicamente el trigger de abajo.
drop policy if exists cambios_turnos_staff_ve on public.cambios_turnos;
create policy cambios_turnos_staff_ve on public.cambios_turnos
  for select using (public.es_staff());

revoke all on public.cambios_turnos from anon, authenticated;
grant select on public.cambios_turnos to authenticated;

create or replace function public.trg_registrar_cambio_turno()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_accion text;
begin
  if auth.uid() is distinct from new.alumno_id then
    return new; -- lo hizo el estudio o un proceso automático
  end if;

  if new.estado = 'reservada' and (tg_op = 'INSERT' or old.estado <> 'reservada') then
    v_accion := 'reservo';
  elsif tg_op = 'UPDATE' and old.estado = 'reservada' and new.estado = 'cancelada' then
    v_accion := 'cancelo';
  else
    return new; -- la lista de espera no cuenta
  end if;

  begin
    insert into public.cambios_turnos (alumna_id, accion, fecha, hora)
    select new.alumno_id, v_accion, t.fecha, t.hora
    from public.turnos t where t.id = new.turno_id;
  exception when others then
    null; -- un problema con el historial no puede frenar la reserva ni la cancelación
  end;
  return new;
end;
$$;

revoke execute on function public.trg_registrar_cambio_turno() from public, anon, authenticated;

drop trigger if exists registrar_cambio_turno on public.reservas;
create trigger registrar_cambio_turno
  after insert or update of estado on public.reservas
  for each row execute function public.trg_registrar_cambio_turno();

delete from public.configuracion where clave = 'cambios_por_mes';

commit;
