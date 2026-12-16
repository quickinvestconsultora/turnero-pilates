-- Arregla el botón "Cambiar" de la app de la alumna: un cambio dentro del mismo mes se puede aunque
-- ya tenga todas sus clases (o más). Correr entero en el SQL Editor del proyecto del turnero
-- (jgfqqiepceeyhvsbutal). Se puede correr las veces que haga falta.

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
  if current_setting('forteva.cambio_mismo_mes', true) = '1' then
    return new; -- está cambiando un turno por otro del mismo mes: no suma clases (cambiar_turno)
  end if;

  -- Dos reservas de la misma clienta a la vez se cuentan de a una.
  perform pg_advisory_xact_lock(hashtextextended(new.alumno_id::text, 0));
  if public.supera_clases_semana(new.alumno_id, new.turno_id) then
    raise exception 'LIMITE_SEMANAL';
  end if;
  return new;
end;
$$;

revoke execute on function public.trg_limite_semanal() from public, anon, authenticated;

create or replace function public.cambiar_turno(p_viejo uuid, p_nuevo uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_res       json;
  v_mismo_mes boolean;
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión.';
  end if;
  if p_viejo = p_nuevo then
    raise exception 'Elegí un turno distinto del que ya tenés.';
  end if;
  if exists (select 1 from public.reservas
             where turno_id = p_nuevo and alumno_id = auth.uid() and estado in ('reservada', 'lista_espera')) then
    raise exception 'Ya estás anotada en ese turno.';
  end if;

  select date_trunc('month', v.fecha) = date_trunc('month', n.fecha) into v_mismo_mes
  from public.turnos v, public.turnos n
  where v.id = p_viejo and n.id = p_nuevo;

  -- Falla si no tenía ese turno: por eso el permiso de abajo nunca suma una clase de más.
  perform public.cancelar_reserva(p_viejo);

  if v_mismo_mes then
    perform set_config('forteva.cambio_mismo_mes', '1', true);
  end if;
  v_res := public.reservar_turno(p_nuevo);
  perform set_config('forteva.cambio_mismo_mes', '', true);

  if (v_res ->> 'estado') is distinct from 'reservada' then
    raise exception 'Ese turno está completo. Elegí otro: el que tenías no se toca.';
  end if;
  return v_res;
end;
$$;

grant execute on function public.cambiar_turno(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

select 'Listo: ya se puede cambiar aunque tenga todas las clases del mes' as resultado;
