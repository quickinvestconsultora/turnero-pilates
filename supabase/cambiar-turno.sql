-- Activa el botón "Cambiar" de la app de la alumna. Correr entero en el SQL Editor del proyecto
-- del turnero (jgfqqiepceeyhvsbutal). Es la misma función que está al final de schema.sql y se
-- puede correr las veces que haga falta.

create or replace function public.cambiar_turno(p_viejo uuid, p_nuevo uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_res json;
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión.';
  end if;
  if p_viejo = p_nuevo then
    raise exception 'Elegí un turno distinto del que ya tenés.';
  end if;

  perform public.cancelar_reserva(p_viejo);
  v_res := public.reservar_turno(p_nuevo);

  if (v_res ->> 'estado') is distinct from 'reservada' then
    raise exception 'Ese turno está completo. Elegí otro: el que tenías no se toca.';
  end if;
  return v_res;
end;
$$;

grant execute on function public.cambiar_turno(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

select 'Listo: ya se puede cambiar de turno' as resultado;
