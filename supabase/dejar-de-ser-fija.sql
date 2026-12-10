-- Correr UNA vez en Supabase (SQL Editor > New query > pegar todo > Run).
-- Cuando una clienta deja de ser fija, se cancelan juntos todos sus próximos turnos de ese horario.
-- Se puede volver a correr sin romper nada. Ya está incluido en schema.sql.

begin;

alter table public.cambios_turnos drop constraint if exists cambios_turnos_accion_check;
alter table public.cambios_turnos
  add constraint cambios_turnos_accion_check check (accion in ('reservo', 'cancelo', 'dejo_fija'));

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
  if current_setting('forteva.sin_historial', true) = '1' then
    return new; -- dejar_fija_y_turnos anota un solo renglón por todos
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

-- La alumna deja de ser fija y se cancelan juntos todos sus próximos turnos de ese horario
-- (también la lista de espera). Si al más cercano le faltan menos de 2 horas, ese se mantiene,
-- igual que en cancelar_reserva. Devuelve cuántos canceló y cuántos se mantienen.
create or replace function public.dejar_fija_y_turnos(p_plantilla_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ahora      timestamp := now() at time zone 'America/Argentina/Buenos_Aires';
  v_ids        uuid[];
  v_cancelados int;
  v_quedan     int;
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión.';
  end if;

  delete from public.inscripciones_fijas
  where alumna_id = auth.uid() and plantilla_id = p_plantilla_id;
  if not found then
    raise exception 'Ya no sos fija en ese horario.';
  end if;

  -- En el historial de la ficha queda un solo renglón, no uno por cada turno.
  perform set_config('forteva.sin_historial', '1', true);

  -- Se bloquean los turnos en orden, para serializar la promoción de las listas de espera.
  perform 1
  from public.turnos t
  where t.plantilla_id = p_plantilla_id and not t.cancelado and (t.fecha + t.hora) >= v_ahora
    and exists (select 1 from public.reservas r where r.turno_id = t.id and r.alumno_id = auth.uid())
  order by t.id
  for update;

  with bajas as (
    update public.reservas r
      set estado = 'cancelada', cancelada_por_alumna = (r.estado = 'reservada')
    from public.turnos t
    where t.id = r.turno_id
      and t.plantilla_id = p_plantilla_id
      and not t.cancelado
      and r.alumno_id = auth.uid()
      and (
        (r.estado = 'reservada' and (t.fecha + t.hora) - interval '2 hours' >= v_ahora)
        or (r.estado = 'lista_espera' and (t.fecha + t.hora) >= v_ahora)
      )
    returning r.id
  )
  select array_agg(id), count(*) into v_ids, v_cancelados from bajas;

  -- Se borran esas filas para que, si vuelve a quedar fija, se la anote de nuevo en esas fechas.
  delete from public.reservas where id = any (v_ids);

  perform set_config('forteva.sin_historial', '', true);

  select count(*) into v_quedan
  from public.reservas r
  join public.turnos t on t.id = r.turno_id
  where r.alumno_id = auth.uid()
    and t.plantilla_id = p_plantilla_id
    and not t.cancelado
    and r.estado = 'reservada'
    and (t.fecha + t.hora) >= v_ahora;

  begin
    insert into public.cambios_turnos (alumna_id, accion, fecha, hora)
    select auth.uid(), 'dejo_fija',
           v_ahora::date + ((pl.dia_semana - extract(dow from v_ahora)::int + 7) % 7), pl.hora
    from public.plantillas_turno pl where pl.id = p_plantilla_id;
  exception when others then
    null;
  end;

  return json_build_object('cancelados', v_cancelados, 'quedan', v_quedan);
end;
$$;

revoke execute on function public.dejar_fija_y_turnos(uuid) from public, anon;
grant execute on function public.dejar_fija_y_turnos(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
