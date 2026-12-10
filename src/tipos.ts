export type Rol = 'alumno' | 'instructora' | 'staff'
export type Nivel = 'principiante' | 'intermedio' | 'avanzado'
export type EstadoCuenta = 'prueba' | 'al_dia' | 'pendiente'

export type Perfil = {
  id: string
  nombre: string
  apellido: string
  dni: string | null
  telefono: string
  rol: Rol
  nivel: Nivel | null
  lesiones: string | null
  contacto_emergencia_nombre: string | null
  contacto_emergencia_telefono: string | null
  estado_cuenta: EstadoCuenta
  pago_actualizado_en: string | null
  al_dia_hasta: string | null // 'YYYY-MM-DD': cuándo vence el abono
  clases_por_semana?: number | null // máximo de clases por semana (null = sin máximo)
  sin_app?: boolean // no usa la app: la dio de alta y la maneja el estudio
  abono_fecha_cargada?: boolean // la fecha es real (pago o carga a mano): recién ahí se muestra
  deslinde_aceptado_en: string | null
  deslinde_pdf_subido: boolean
  fecha_nacimiento: string | null
  objetivo: string | null
  experiencia_previa: string | null
  foto_ruta: string | null // ruta en el bucket privado "fichas"
  bio: string | null
  foto_url: string | null
  formacion: string | null
  especialidades: string | null
  experiencia: string | null
  frase: string | null
  instagram: string | null
  creado_en: string
  desactivada_en: string | null // el staff la desactivó (o pasó 6 meses sin entrar): no reserva
  desactivada_motivo: string | null
}

// Perfil público de una profesora (lo que ven las alumnas).
export type Profesora = {
  id: string
  nombre: string
  bio: string | null
  foto_url: string | null
  formacion: string | null
  especialidades: string | null // separadas por coma o salto de línea
  experiencia: string | null
  frase: string | null
  instagram: string | null // solo el usuario, sin @
}

export type Observacion = {
  id: string
  alumna_id: string
  autor_id: string | null
  texto: string
  creado_en: string
}

export type EstadoReserva ='reservada' | 'lista_espera' | 'cancelada'
export type EstadoAsistencia = 'asistio' | 'ausente'

// Fila que devuelve la función listar_turnos (vista del alumno).
export type TurnoDisponible = {
  id: string
  fecha: string // 'YYYY-MM-DD'
  hora: string // 'HH:MM:SS'
  duracion_min: number
  cupo: number
  instructor: string | null
  instructora_id: string | null
  plantilla_id: string | null
  nota: string | null
  ocupados: number
  mi_estado: EstadoReserva | null
  promovida_sin_ver: boolean | null // subió de la lista de espera y todavía no vio el aviso
  cancelado: boolean // el estudio lo canceló (feriado, etc.): se muestra pero no se puede reservar
  motivo_cancelacion: string | null
}

export type PlantillaTurno = {
  id: string
  dia_semana: number // 0 = domingo
  hora: string
  duracion_min: number
  cupo: number
  instructor: string | null
  instructora_id: string | null
  activa: boolean
  creado_en: string
}

// Una clase de la alumna en su historial (ver FichaCliente).
export type ItemHistorial = {
  fecha: string
  hora: string
  instructor: string | null
  asistencia: EstadoAsistencia | null
}

// Movimiento que hizo la propia clienta en sus turnos (ver CambiosDelMes).
export type CambioTurno = {
  id: string
  accion: 'reservo' | 'cancelo' | 'dejo_fija'
  fecha: string
  hora: string
  creado_en: string
}

// Persona anotada en un turno por la profesora o el staff, sin cuenta todavía.
export type Invitada = {
  id: string
  nombre: string
  apellido: string
  telefono: string
  asistencia: EstadoAsistencia | null
}

// Turno con sus reservas embebidas (vista del staff).
export type TurnoConReservas = {
  id: string
  fecha: string
  hora: string
  duracion_min: number
  cupo: number
  instructor: string | null
  instructora_id: string | null
  plantilla_id: string | null
  cancelado: boolean
  nota: string | null
  reservas_invitadas: Invitada[]
  reservas: {
    id: string
    alumno_id: string
    estado: EstadoReserva
    creado_en: string
    asistencia: EstadoAsistencia | null
    perfiles: {
      nombre: string
      apellido: string
      telefono: string
      lesiones: string | null
      estado_cuenta: EstadoCuenta
      al_dia_hasta: string | null
    } | null
  }[]
}

// Lo que devuelve la función estadisticas(desde, hasta).
export type Estadisticas = {
  turnos_dictados: number
  cupo_total: number
  reservas_totales: number
  alumnas_activas: number
  asistieron: number
  ausentes: number
  por_horario: {
    dia_semana: number
    hora: string
    turnos: number
    cupo_total: number
    reservas: number
  }[]
  ausencias_por_alumna: { nombre: string; ausencias: number }[]
}
