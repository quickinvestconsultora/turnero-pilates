import { supabase } from '../lib/supabase'
import type { TurnoDisponible } from '../tipos'
import { finDeMes, hoyIso, inicioDeMes, sumarDias } from '../fechas'

// Se traen los turnos de los próximos 90 días: en "Mis turnos" la alumna ve sus turnos fijos de
// todo ese período (aunque todavía no haya pagado esos meses).
export function hastaCuandoVeLaAlumna(): string {
  return sumarDias(hoyIso(), 90)
}

// Para reservar, la lista de "Turnos disponibles" llega hasta el fin del mes que viene (así, con
// un abono mensual puede reservar el mes entero que paga, sin importar qué día del mes sea).
export function hastaDisponibles(): string {
  return finDeMes(hoyIso(), 1)
}

// Hasta cuántas horas antes del turno se puede cancelar o cambiar un lugar
// confirmado. Tiene que coincidir con el margen de cancelar_reserva() en
// supabase/schema.sql (la base es la que lo hace cumplir de verdad).
export const HORAS_LIMITE_CANCELAR = 2

export async function listarTurnos(): Promise<TurnoDisponible[]> {
  const desde = hoyIso()
  const hasta = hastaCuandoVeLaAlumna()

  const { data, error } = await supabase.rpc('listar_turnos', {
    p_desde: desde,
    p_hasta: hasta,
  })

  if (error) throw new Error(error.message)
  return (data ?? []) as TurnoDisponible[]
}

export type ResultadoReserva = {
  estado: 'reservada' | 'lista_espera'
  primeraClase: boolean
}

export async function reservar(turnoId: string): Promise<ResultadoReserva> {
  const { data, error } = await supabase.rpc('reservar_turno', { p_turno_id: turnoId })
  if (error) throw new Error(limpiarError(error.message))
  const resultado = data as { estado: 'reservada' | 'lista_espera'; primera_clase: boolean }
  return { estado: resultado.estado, primeraClase: resultado.primera_clase }
}

export type ResultadoSerie = {
  reservadas: number
  ya_anotada: number
  sin_lugar: string[] // fechas 'YYYY-MM-DD' que estaban completas
  sin_cobertura: string[] // fechas posteriores al fin del abono
  sin_semana?: string[] // fechas en que ya tiene todas sus clases de la semana
}

// Anota a la alumna en todos los turnos del mismo turno fijo dentro del mes.
export async function reservarSerie(turnoId: string): Promise<ResultadoSerie> {
  const { data, error } = await supabase.rpc('reservar_serie', { p_turno_id: turnoId })
  if (error) throw new Error(limpiarError(error.message))
  return data as ResultadoSerie
}

// La alumna ya vio el aviso de "se liberó un lugar y quedaste anotada".
export async function marcarPromocionVista(turnoId: string): Promise<void> {
  const { error } = await supabase.rpc('marcar_promocion_vista', { p_turno_id: turnoId })
  if (error) throw new Error(limpiarError(error.message))
}

// Pasa su lugar de un turno a otro de una vez (si el nuevo no se puede tomar, conserva el que tenía).
export async function cambiarTurno(viejoId: string, nuevoId: string): Promise<void> {
  const { error } = await supabase.rpc('cambiar_turno', { p_viejo: viejoId, p_nuevo: nuevoId })
  if (error) throw new Error(limpiarError(error.message))
}

// Cuántas clases tiene anotadas en cada mes (desde el mes actual): las que ya tuvo, las que viene y
// las de lista de espera. No cuentan las canceladas.
export async function clasesPorMes(): Promise<{ mes: string; usadas: number }[]> {
  const { data, error } = await supabase
    .from('reservas')
    .select('estado, turnos!inner ( fecha, cancelado )')
    .in('estado', ['reservada', 'lista_espera'])
    .eq('turnos.cancelado', false)
    .gte('turnos.fecha', inicioDeMes(hoyIso()))
  if (error) throw new Error(error.message)
  const cuenta = new Map<string, number>()
  for (const r of (data ?? []) as unknown as { turnos: { fecha: string } }[]) {
    const mes = r.turnos.fecha.slice(0, 7)
    cuenta.set(mes, (cuenta.get(mes) ?? 0) + 1)
  }
  return [...cuenta.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mes, usadas]) => ({ mes, usadas }))
}

export async function cancelar(turnoId: string): Promise<void> {
  const { error } = await supabase.rpc('cancelar_reserva', { p_turno_id: turnoId })
  if (error) throw new Error(limpiarError(error.message))
}

// Postgres antepone cosas como 'P0001: '. Nos quedamos con el texto.
function limpiarError(mensaje: string): string {
  return mensaje.replace(/^[A-Z0-9]{5}:\s*/, '')
}
