import { supabase } from '../lib/supabase'
import type { CambioTurno,
  EstadoAsistencia,
  EstadoCuenta,
  ItemHistorial,
  Nivel,
  Observacion,
  Perfil,
} from '../tipos'
import { yaPaso } from '../fechas'

export async function listarObservaciones(alumnaId: string): Promise<Observacion[]> {
  const { data, error } = await supabase
    .from('observaciones_clientes')
    .select('id, alumna_id, autor_id, texto, creado_en')
    .eq('alumna_id', alumnaId)
    .order('creado_en', { ascending: false })

  if (error) throw new Error(error.message)
  return (data ?? []) as Observacion[]
}

export async function agregarObservacion(alumnaId: string, texto: string): Promise<void> {
  const { error } = await supabase
    .from('observaciones_clientes')
    .insert({ alumna_id: alumnaId, texto: texto.trim() })

  if (error) throw new Error(error.message)
}

export async function borrarObservacion(id: string): Promise<void> {
  const { error } = await supabase.from('observaciones_clientes').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

// paraProfesora: la lista que ve una profesora, que sale de una función de la
// base que no incluye el estado de cuenta ni ningún dato de pagos.
export async function listarClientes(paraProfesora = false): Promise<Perfil[]> {
  if (paraProfesora) {
    const { data, error } = await supabase.rpc('clientes_para_instructora')
    if (error) throw new Error(error.message)
    return (data ?? []) as unknown as Perfil[]
  }

  const { data, error } = await supabase
    .from('perfiles')
    .select('*')
    .eq('rol', 'alumno')
    .order('nombre', { ascending: true })

  if (error) throw new Error(error.message)
  return (data ?? []) as Perfil[]
}

// El staff convierte a una alumna registrada en profesora (o la devuelve).
export async function actualizarRol(id: string, rol: 'alumno' | 'instructora'): Promise<void> {
  const { error } = await supabase.from('perfiles').update({ rol }).eq('id', id)
  if (error) throw new Error(error.message)
}

// Clases que la alumna reservó y ya pasaron, de la más reciente a la más
// vieja, con la asistencia que cargó el staff (null = sin marcar).
export async function listarHistorial(alumnaId: string): Promise<ItemHistorial[]> {
  const { data, error } = await supabase
    .from('reservas')
    .select('asistencia, turnos ( fecha, hora, instructor, cancelado )')
    .eq('alumno_id', alumnaId)
    .eq('estado', 'reservada')

  if (error) throw new Error(error.message)

  type Fila = {
    asistencia: EstadoAsistencia | null
    turnos: { fecha: string; hora: string; instructor: string | null; cancelado: boolean } | null
  }
  return ((data ?? []) as unknown as Fila[])
    .filter((f) => f.turnos && !f.turnos.cancelado && yaPaso(f.turnos.fecha, f.turnos.hora))
    .map((f) => ({
      fecha: f.turnos!.fecha,
      hora: f.turnos!.hora,
      instructor: f.turnos!.instructor,
      asistencia: f.asistencia,
    }))
    .sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora))
}

// Lo que la clienta reservó o canceló por su cuenta en el mes en curso, lo último primero.
export async function listarCambiosDelMes(alumnaId: string): Promise<CambioTurno[]> {
  const hoy = new Date()
  const desde = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
  const { data, error } = await supabase
    .from('cambios_turnos')
    .select('id, accion, fecha, hora, creado_en')
    .eq('alumna_id', alumnaId)
    .gte('creado_en', desde.toISOString())
    .order('creado_en', { ascending: false })

  if (error) throw new Error(error.message)
  return data ?? []
}

// Cambia el estado a "prueba" o "debe" (sin fecha de abono). Pasar a "al día"
// se hace siempre registrando el pago: ver registrarPago.
export async function actualizarEstadoCuenta(
  id: string,
  estado: Exclude<EstadoCuenta, 'al_dia'>,
): Promise<void> {
  const { error } = await supabase
    .from('perfiles')
    .update({
      estado_cuenta: estado,
      pago_actualizado_en: new Date().toISOString(),
      al_dia_hasta: null,
    })
    .eq('id', id)

  if (error) throw new Error(error.message)
}

export type MedioPago = 'transferencia' | 'mercado_pago' | 'efectivo' | 'otro'

export const ETIQUETA_MEDIO: Record<MedioPago, string> = {
  transferencia: 'Transferencia',
  mercado_pago: 'Mercado Pago',
  efectivo: 'Efectivo',
  otro: 'Otro',
}

export type ConceptoPago = 'mes' | 'clase' | 'otro'

export const ETIQUETA_CONCEPTO: Record<ConceptoPago, string> = {
  mes: 'Mes completo',
  clase: 'Clase suelta',
  otro: 'Otro',
}

export type Pago = {
  id: string
  numero: number | null // número correlativo del recibo
  monto: number | null
  medio: MedioPago
  concepto: ConceptoPago
  nota: string | null
  abono_hasta: string | null
  creado_en: string
  comprobante_ruta?: string | null // archivo en el bucket "comprobantes"
}

// Carga un pago a mano: con fecha real, concepto y hasta cuándo cubre. Si
// `dejarAlDia` es true, además la deja al día hasta esa fecha; si no, solo
// queda en el historial.
export async function registrarPagoManual(datos: {
  alumnaId: string
  monto: number | null
  medio: MedioPago
  concepto: ConceptoPago
  nota: string
  fecha: string
  hasta: string | null
  dejarAlDia: boolean
}): Promise<void> {
  const { error } = await supabase.rpc('registrar_pago_manual', {
    p_alumna_id: datos.alumnaId,
    p_monto: datos.monto,
    p_medio: datos.medio,
    p_concepto: datos.concepto,
    p_nota: datos.nota,
    p_fecha: datos.fecha,
    p_hasta: datos.hasta,
    p_dejar_al_dia: datos.dejarAlDia,
  })
  if (error) throw new Error(error.message)
}

// El staff corrige los datos de una alumna desde su ficha.
export type DatosAlumna = {
  nombre: string
  apellido: string
  dni: string
  telefono: string
  nivel: Nivel | null
  fecha_nacimiento: string | null
  objetivo: string
  experiencia_previa: string
  lesiones: string
  contacto_emergencia_nombre: string
  contacto_emergencia_telefono: string
}

export async function actualizarDatosAlumna(id: string, d: DatosAlumna): Promise<void> {
  const { error } = await supabase
    .from('perfiles')
    .update({
      nombre: d.nombre.trim(),
      apellido: d.apellido.trim(),
      dni: d.dni.trim() || null,
      telefono: d.telefono.trim(),
      nivel: d.nivel,
      fecha_nacimiento: d.fecha_nacimiento || null,
      objetivo: d.objetivo.trim() || null,
      experiencia_previa: d.experiencia_previa.trim() || null,
      lesiones: d.lesiones.trim() || null,
      contacto_emergencia_nombre: d.contacto_emergencia_nombre.trim() || null,
      contacto_emergencia_telefono: d.contacto_emergencia_telefono.trim() || null,
    })
    .eq('id', id)
  if (error) throw new Error(error.message)
}

// Registra el cobro en el historial y deja a la alumna "al día" hasta `hasta`,
// todo en un paso (lo hace la base, solo el staff).
export async function registrarPago(datos: {
  alumnaId: string
  monto: number | null
  medio: MedioPago
  nota: string
  hasta: string
}): Promise<void> {
  const { error } = await supabase.rpc('registrar_pago', {
    p_alumna_id: datos.alumnaId,
    p_monto: datos.monto,
    p_medio: datos.medio,
    p_nota: datos.nota,
    p_hasta: datos.hasta,
  })
  if (error) throw new Error(error.message)
}

export async function listarPagos(alumnaId: string): Promise<Pago[]> {
  const { data, error } = await supabase
    .from('pagos_clientes')
    .select('*')
    .eq('alumna_id', alumnaId)
    .order('creado_en', { ascending: false })

  if (error) throw new Error(error.message)
  // numeric llega como texto desde la base.
  return ((data ?? []) as unknown as (Omit<Pago, 'monto'> & { monto: string | null })[]).map(
    (p) => ({ ...p, monto: p.monto === null ? null : Number(p.monto) }),
  )
}

export async function borrarPago(id: string): Promise<void> {
  const { error } = await supabase.from('pagos_clientes').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

// Staff: carga a mano cuándo vence el abono de una clienta (queda al día hasta esa fecha).
export async function fijarVencimiento(id: string, fecha: string): Promise<void> {
  const { error } = await supabase
    .from('perfiles')
    .update({ al_dia_hasta: fecha, estado_cuenta: 'al_dia', abono_fecha_cargada: true, aviso_vencimiento_para: null })
    .eq('id', id)
  if (error) throw new Error(error.message)
}

// Staff: cuántas clases por semana puede reservar la clienta (null = sin máximo).
export async function fijarClasesPorSemana(id: string, clases: number | null): Promise<void> {
  const { error } = await supabase.from('perfiles').update({ clases_por_semana: clases }).eq('id', id)
  if (error) throw new Error(error.message)
}

// Staff: da de alta a una clienta que no usa la app (lo hace la función "crear-clienta").
export async function crearClientaSinApp(datos: {
  nombre: string
  apellido: string
  telefono: string
  dni: string
}): Promise<string> {
  const { data, error } = await supabase.functions.invoke('crear-clienta', { body: datos })
  if (error) {
    // El motivo viene en el cuerpo de la respuesta de la función.
    const respuesta = (error as { context?: Response }).context
    const detalle = respuesta ? ((await respuesta.json().catch(() => null)) as { error?: string } | null) : null
    throw new Error(detalle?.error ?? 'No se pudo crear la clienta. ¿Está desplegada la función crear-clienta?')
  }
  return (data as { id: string }).id
}

// Marca que la clienta abrió la app (el servidor lo cuenta como máximo una vez por hora).
export async function registrarAcceso(): Promise<void> {
  await supabase.rpc('registrar_acceso')
}

// Staff: desactiva a una clienta y la saca de todos sus turnos (fijos y reservados).
export async function desactivarAlumna(id: string): Promise<{ fijas: number; turnos: number }> {
  const { data, error } = await supabase.rpc('desactivar_alumna', { p_alumna_id: id })
  if (error) throw new Error(error.message)
  const r = (data ?? {}) as { fijas?: number; turnos?: number }
  return { fijas: Number(r.fijas ?? 0), turnos: Number(r.turnos ?? 0) }
}

export async function reactivarAlumna(id: string): Promise<void> {
  const { error } = await supabase.rpc('reactivar_alumna', { p_alumna_id: id })
  if (error) throw new Error(error.message)
}

// Staff: cuándo entró por última vez y cuándo se borraría si está desactivada.
export async function ingresoDeAlumna(id: string): Promise<{ ultimoIngreso: string | null; borradoEl: string | null }> {
  const { data, error } = await supabase.rpc('ingreso_de_alumna', { p_alumna_id: id })
  if (error) throw new Error(error.message)
  const r = (data ?? {}) as { ultimo_ingreso?: string | null; borrado_el?: string | null }
  return { ultimoIngreso: r.ultimo_ingreso ?? null, borradoEl: r.borrado_el ?? null }
}
