-- Movimientos de una clienta: su plan, cuántas clases tiene anotadas por mes, cada vez que se anotó o
-- canceló, sus turnos, turnos fijos, pagos, comprobantes y observaciones. Solo lee. Correr en el SQL
-- Editor del proyecto del turnero (jgfqqiepceeyhvsbutal). Para otra clienta, cambiar el nombre y el
-- apellido de abajo. Las horas salen en hora de Argentina.
--
-- "Ella se anotó / canceló" es el recorrido completo de lo que hizo desde la app (se guarda desde el
-- 9/12). Un intento que dio error no queda registrado. "Turno" es cómo quedó cada turno hoy.

with c as (
  select p.id, p.nombre, p.apellido, p.clases_por_semana, p.creado_en
  from public.perfiles p
  where coalesce(p.nombre, '') || ' ' || coalesce(p.apellido, '') ilike '%martina%'
    and coalesce(p.nombre, '') || ' ' || coalesce(p.apellido, '') ilike '%rizzi%'
)
select coalesce(to_char(x.cuando at time zone 'America/Argentina/Buenos_Aires', 'DD/MM/YYYY HH24:MI'), '-') as cuando,
       x.tipo, x.detalle
from (
  select null::timestamptz as cuando, '1 Plan' as tipo,
         c.nombre || ' ' || c.apellido || ' · '
           || coalesce(c.clases_por_semana || ' por semana = ' || c.clases_por_semana * 4 || ' por mes',
                       'sin tope cargado') as detalle
  from c

  union all
  select null::timestamptz, '2 Clases del mes',
         to_char(date_trunc('month', t.fecha), 'MM/YYYY') || ': ' || count(*) || ' anotadas o en espera'
  from c
  join public.reservas r on r.alumno_id = c.id
  join public.turnos t on t.id = r.turno_id
  where r.estado in ('reservada', 'lista_espera') and not t.cancelado
    and t.fecha >= date_trunc('month', now() at time zone 'America/Argentina/Buenos_Aires')::date
  group by date_trunc('month', t.fecha)

  union all
  select h.creado_en,
         case h.accion when 'reservo' then 'Ella se anotó' when 'cancelo' then 'Ella canceló' else 'Ella dejó de ser fija' end,
         'turno del ' || to_char(h.fecha, 'DD/MM/YYYY') || ' ' || to_char(h.hora, 'HH24:MI')
  from c join public.cambios_turnos h on h.alumna_id = c.id

  union all
  select c.creado_en, 'Registro', 'Se registró en la app' from c

  union all
  select u.last_sign_in_at, 'Último ingreso', 'Última vez que inició sesión'
  from c join auth.users u on u.id = c.id
  where u.last_sign_in_at is not null

  union all
  select r.creado_en,
         case r.estado
           when 'reservada' then 'Turno: reservado'
           when 'lista_espera' then 'Turno: en espera'
           else case when r.cancelada_por_alumna then 'Turno: lo canceló ella' else 'Turno: cancelado (estudio o sin penalidad)' end
         end,
         to_char(t.fecha, 'DD/MM/YYYY') || ' ' || to_char(t.hora, 'HH24:MI')
           || coalesce(' · ' || t.instructor, '')
           || case when t.cancelado then ' · turno cancelado' else '' end
           || case when r.asistencia is not null then ' · asistencia: ' || r.asistencia else '' end
  from c
  join public.reservas r on r.alumno_id = c.id
  join public.turnos t on t.id = r.turno_id

  union all
  select f.creada_en, 'Turno fijo',
         'Quedó fija los ' || (array['domingo','lunes','martes','miércoles','jueves','viernes','sábado'])[pl.dia_semana + 1]
           || ' a las ' || to_char(pl.hora, 'HH24:MI') || case when pl.activa then '' else ' (horario desactivado)' end
  from c
  join public.inscripciones_fijas f on f.alumna_id = c.id
  join public.plantillas_turno pl on pl.id = f.plantilla_id

  union all
  select pc.creado_en, 'Pago',
         coalesce('$' || pc.monto::text, 'sin monto') || ' · ' || pc.medio || ' · ' || pc.concepto
           || coalesce(' · ' || pc.nota, '')
  from c join public.pagos_clientes pc on pc.alumna_id = c.id

  union all
  select cp.creado_en, 'Comprobante subido', 'Estado: ' || cp.estado || coalesce(' · ' || cp.nota, '')
  from c join public.comprobantes_pago cp on cp.alumna_id = c.id

  union all
  select o.creado_en, 'Observación del estudio', left(o.texto, 200)
  from c join public.observaciones_clientes o on o.alumna_id = c.id
) x
order by (x.cuando is null) desc, case when x.cuando is null then x.tipo end, x.cuando desc;
