import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRecordado } from '../recordar'
import type { Perfil, Profesora, TurnoDisponible } from '../tipos'
import { cerrarSesion } from '../servicios/perfil'
import { registrarAcceso } from '../servicios/clientes'
import { listarFotosGaleria, listarProfesoras } from '../servicios/profesoras'
import { listarMisComprobantes } from '../servicios/comprobantes'
import type { FotoGaleria } from '../servicios/profesoras'
import {
  cancelar,
  listarTurnos,
  reservar,
  marcarPromocionVista,
  reservarSerie,
  HORAS_LIMITE_CANCELAR,
  cambiarTurno,
  clasesPorMes,
  hastaDisponibles,
} from '../servicios/turnos'
import {
  diaSemanaPlural,
  encabezadoDiaCorto,
  NOMBRE_DIA,
  faltanMenosDe,
  horaCorta,
  nombreMes,
  yaPaso,
} from '../fechas'
import { diaMes } from '../cuenta'
import CabeceraApp from './CabeceraApp'
import EditarPerfil from './EditarPerfil'
import AvisoPago from './AvisoPago'
import AvisoPromocion from './AvisoPromocion'
import CartelAnuncios from './CartelAnuncios'
import UltimoPago from './UltimoPago'
import RetornoPago from './RetornoPago'
import EncuestaClase from './EncuestaClase'
import EstadoAbono from './EstadoAbono'
import InstalarApp from './InstalarApp'
import { TarjetaNotificaciones } from './Notificaciones'
import AgregarAlCalendario from './AgregarAlCalendario'
import { descargarIcs } from '../calendario'
import { dejarFijaYTurnos, fijarAlumna, misFijas } from '../servicios/fijas'
import type { Fija } from '../servicios/fijas'
import AvisoPrimeraClase from './AvisoPrimeraClase'
import MiCuenta from './MiCuenta'
import ModalPago from './ModalPago'
import AvisoLimiteSemanal from './AvisoLimiteSemanal'
import PreguntaFija from './PreguntaFija'
import CambiarTurno from './CambiarTurno'
import ContadorClases from './ContadorClases'
import TutorialAlumna from './TutorialAlumna'
import ModalProfesora from './ModalProfesora'

type Vista = 'disponibles' | 'mios'

type Props = {
  perfil: Perfil
  onPerfilActualizado: (p: Perfil) => void
}

export default function AlumnoApp({ perfil, onPerfilActualizado }: Props) {
  const [vista, setVista] = useRecordado<Vista>('alumna-vista', 'mios')
  const [turnos, setTurnos] = useState<TurnoDisponible[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupadoId, setOcupadoId] = useState<string | null>(null)
  const [editandoPerfil, setEditandoPerfil] = useState(false)
  const [mostrandoCuenta, setMostrandoCuenta] = useState(false)
  const [limiteSemanal, setLimiteSemanal] = useState(false)
  // Turno que la alumna quiere pasar a otro horario.
  const [cambiando, setCambiando] = useState<TurnoDisponible | null>(null)
  const [clasesMes, setClasesMes] = useState<{ mes: string; usadas: number }[]>([])
  const [verTutorial, setVerTutorial] = useState(false)
  // La tarjeta de bienvenida al tutorial se muestra hasta que la alumna la cierra o lo abre.
  const [tarjetaTutorial, setTarjetaTutorial] = useState(() => {
    try {
      return localStorage.getItem('forteva-tutorial-visto') !== '1'
    } catch {
      return false
    }
  })
  const cerrarTarjetaTutorial = () => {
    setTarjetaTutorial(false)
    try {
      localStorage.setItem('forteva-tutorial-visto', '1')
    } catch {
      // sin almacenamiento: vuelve a aparecer la próxima vez
    }
  }  // Turno recién reservado sobre el que se le ofrece quedarse fija.
  const [ofrecerFija, setOfrecerFija] = useState<TurnoDisponible | null>(null)
  const [pagoRequerido, setPagoRequerido] = useState<false | 'turno' | 'mes'>(false)
  const [avisoPrimeraClase, setAvisoPrimeraClase] = useState(false)
  const [profesoras, setProfesoras] = useState<Profesora[]>([])
  const [profesoraAbierta, setProfesoraAbierta] = useState<Profesora | null>(null)

  const [galeria, setGaleria] = useState<FotoGaleria[]>([])
  const [comprobantePendiente, setComprobantePendiente] = useState(false)

  const cargarComprobantes = useCallback(async () => {
    try {
      const mios = await listarMisComprobantes()
      setComprobantePendiente(mios.some((c) => c.estado === 'pendiente'))
    } catch {
      setComprobantePendiente(false)
    }
  }, [])

  useEffect(() => {
    cargarComprobantes()
  }, [cargarComprobantes])

  // Avisa que la clienta está usando la app (evita que la tomemos por inactiva).
  useEffect(() => {
    void registrarAcceso().catch(() => undefined)
  }, [])

  // Horarios en los que quedó "fija": se anota sola en los turnos nuevos.
  const [fijas, setFijas] = useState<Fija[]>([])
  const cargarFijas = useCallback(async () => {
    try {
      setFijas(await misFijas())
    } catch {
      setFijas([])
    }
  }, [])

  useEffect(() => {
    cargarFijas()
  }, [cargarFijas])

  useEffect(() => {
    // Si falla, el nombre de la profesora se ve igual, solo que sin ficha.
    listarProfesoras()
      .then(setProfesoras)
      .catch(() => setProfesoras([]))
    listarFotosGaleria()
      .then(setGaleria)
      .catch(() => setGaleria([]))
  }, [])

  const cargar = useCallback(async () => {
    setError('')
    try {
      setTurnos(await listarTurnos())
      // El contador es un extra: si falla, el resto de la pantalla sigue igual.
      clasesPorMes()
        .then(setClasesMes)
        .catch(() => setClasesMes([]))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los turnos.')
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const accionSerie = async (turno: TurnoDisponible) => {
    setOcupadoId(turno.id)
    setError('')
    setAviso('')
    try {
      const r = await reservarSerie(turno.id)
      const partes = [
        r.reservadas > 0
          ? `Te anotamos en ${r.reservadas} turno${r.reservadas === 1 ? '' : 's'}.`
          : 'No quedó ningún turno nuevo para anotarte.',
      ]
      if (r.ya_anotada > 0) partes.push(`Ya estabas anotada en ${r.ya_anotada}.`)
      if (r.sin_lugar.length > 0) {
        partes.push(`No había lugar el ${r.sin_lugar.map(diaMes).join(', ')}.`)
      }
      if (r.sin_cobertura.length > 0) {
        partes.push(`Tu abono no cubre el ${r.sin_cobertura.map(diaMes).join(', ')}.`)
      }
      if (r.sin_semana && r.sin_semana.length > 0) {
        partes.push(`Ya tenés todas tus clases de la semana del ${r.sin_semana.map(diaMes).join(', ')}.`)
      }
      setAviso(partes.join(' '))
      await cargar()
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : 'No se pudo completar la acción.'
      if (mensaje === 'PAGO_REQUERIDO') setPagoRequerido('mes')
      else setError(mensaje)
    } finally {
      setOcupadoId(null)
    }
  }

  const accion = async (turno: TurnoDisponible, quiere: 'reservar' | 'cancelar') => {
    setOcupadoId(turno.id)
    setError('')
    setAviso('')
    try {
      if (quiere === 'reservar') {
        const resultado = await reservar(turno.id)
        if (resultado.primeraClase) setAvisoPrimeraClase(true)
        else if (
          resultado.estado === 'reservada' &&
          turno.plantilla_id &&
          puedeSerie &&
          !fijas.some((f) => f.plantilla_id === turno.plantilla_id)
        ) {
          setOfrecerFija(turno)
        }
      } else {
        await cancelar(turno.id)
      }
      await cargar()
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : 'No se pudo completar la acción.'
      if (mensaje === 'PAGO_REQUERIDO') setPagoRequerido('turno')
      else if (mensaje === 'LIMITE_SEMANAL') setLimiteSemanal(true)
      else setError(mensaje)
    } finally {
      setOcupadoId(null)
    }
  }

  const confirmarCambio = async (nuevoId: string) => {
    if (!cambiando) return
    setOcupadoId(cambiando.id)
    setError('')
    setAviso('')
    try {
      const nuevo = turnos.find((t) => t.id === nuevoId)
      await cambiarTurno(cambiando.id, nuevoId)
      setCambiando(null)
      setAviso(nuevo ? `Listo: cambiaste tu turno al ${encabezadoDiaCorto(nuevo.fecha)} a las ${horaCorta(nuevo.hora)}.` : 'Listo: cambiaste tu turno.')
      await cargar()
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : 'No se pudo cambiar el turno.'
      setCambiando(null)
      if (mensaje === 'LIMITE_SEMANAL') setLimiteSemanal(true)
      else setError(mensaje)
    } finally {
      setOcupadoId(null)
    }
  }

  const fijarme = async (turno: TurnoDisponible, pedirConfirmacion = true) => {
    if (!turno.plantilla_id) return
    const dia = diaSemanaPlural(turno.fecha)
    if (
      pedirConfirmacion &&
      !window.confirm(
        `¿Quedarte fija todos los ${dia} a las ${horaCorta(turno.hora)}?` +
          `\n\nTe anotamos sola en cada turno nuevo de ese día y horario, mientras haya lugar. ` +
          `Si un día no podés venir, cancelás ese turno. Para dejar de ser fija, lo sacás desde "Mis turnos".`,
      )
    ) {
      return
    }
    setOcupadoId(turno.id)
    setError('')
    setAviso('')
    try {
      const n = await fijarAlumna(perfil.id, turno.plantilla_id)
      setAviso(
        `Listo: quedaste fija los ${dia} a las ${horaCorta(turno.hora)}. ` +
          (n > 0 ? `Te anotamos en ${n} turno${n === 1 ? '' : 's'} más.` : 'Desde ahora te anotamos sola en cada turno nuevo.'),
      )
      await cargar()
      await cargarFijas()
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : 'No se pudo completar la acción.'
      if (mensaje === 'PAGO_REQUERIDO') setPagoRequerido('turno')
      else setError(mensaje)
    } finally {
      setOcupadoId(null)
    }
  }

  const sacarFija = async (f: Fija) => {
    const horario = `los ${NOMBRE_DIA[f.dia_semana].toLowerCase()} a las ${horaCorta(f.hora)}`
    if (
      !window.confirm(
        `¿Dejar de ser fija ${horario}?\n\nSe cancelan TODOS tus próximos turnos de ese horario ` +
          `y vas a tener que elegir tus clases una por una.`,
      )
    ) {
      return
    }
    setError('')
    setAviso('')
    try {
      const r = await dejarFijaYTurnos(f.plantilla_id)
      await Promise.all([cargar(), cargarFijas()])
      setAviso(
        `Listo: ya no sos fija ${horario}.` +
          (r.cancelados > 0 ? ` Se ${r.cancelados === 1 ? 'canceló 1 turno' : `cancelaron ${r.cancelados} turnos`}.` : '') +
          (r.quedan > 0 ? ' El turno al que le faltan menos de 2 horas se mantiene.' : ''),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la acción.')
    }
  }

  // Todo lo que viene (90 días): de acá salen "Mis turnos". Para reservar se muestra hasta el fin
  // del mes que viene.
  const futuros = useMemo(() => turnos.filter((t) => !yaPaso(t.fecha, t.hora)), [turnos])
  const disponibles = useMemo(() => {
    const limite = hastaDisponibles()
    return futuros.filter((t) => t.fecha <= limite)
  }, [futuros])
  const mios = useMemo(
    () =>
      futuros.filter(
        (t) => !t.cancelado && (t.mi_estado === 'reservada' || t.mi_estado === 'lista_espera'),
      ),
    [futuros],
  )
  // Sus turnos que el estudio canceló (feriado, etc.): se muestran avisando, sin acciones.
  const miosCancelados = useMemo(
    () => futuros.filter((t) => t.cancelado && t.mi_estado === 'reservada'),
    [futuros],
  )
  // Turnos de sus horarios fijos en los que todavía no está anotada (por ejemplo, meses que no
  // pagó): se le muestran igual, avisando que se confirman cuando abone.
  const fijosPendientes = useMemo(() => {
    const suyos = new Set(fijas.map((f) => f.plantilla_id))
    return futuros.filter((t) => t.plantilla_id && suyos.has(t.plantilla_id) && !t.mi_estado && !t.cancelado)
  }, [futuros, fijas])

  const lista =
    vista === 'disponibles'
      ? disponibles
      : [...mios, ...miosCancelados, ...fijosPendientes].sort(
          (a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora),
        )

  // Turnos en los que la base la subió desde la lista de espera y todavía no
  // vio el aviso. Al tocar "Entendido" quedan marcados como vistos.
  const promovidas = useMemo(
    () => mios.filter((t) => t.mi_estado === 'reservada' && t.promovida_sin_ver),
    [mios],
  )
  const entenderPromociones = async () => {
    try {
      await Promise.all(promovidas.map((t) => marcarPromocionVista(t.id)))
    } finally {
      await cargar()
    }
  }

  // "Reservar todo el mes": solo con abono al día. Para cada turno que viene de
  // un turno fijo, cuántos del mismo horario y mes podría sumar hoy (sin
  // reserva, con lugar y dentro de lo que cubre el abono).
  // Ya no hace falta tener el pago al día para reservar (lo controla el estudio).
  const puedeSerie = true
  const seriePorTurno = useMemo(() => {
    const cuenta = new Map<string, number>()
    if (!puedeSerie) return cuenta
    const reservables = disponibles.filter(
      (t) =>
        t.plantilla_id &&
        !t.cancelado &&
        !t.mi_estado &&
        Number(t.ocupados) < t.cupo,
    )
    for (const t of reservables) {
      const n = reservables.filter(
        (o) => o.plantilla_id === t.plantilla_id && o.fecha.slice(0, 7) === t.fecha.slice(0, 7),
      ).length
      cuenta.set(t.id, n)
    }
    return cuenta
  }, [disponibles, puedeSerie])

  return (
    <div className="app">
      <CabeceraApp
        titulo={<strong>Hola, {perfil.nombre || 'alumno'}</strong>}
        acciones={
          <>
            <button type="button" className="link-secundario" onClick={() => setVerTutorial(true)}>
              Ayuda
            </button>
            <button
              type="button"
              className="link-secundario"
              onClick={() => setEditandoPerfil(true)}
            >
              Mis datos
            </button>
            <button
              type="button"
              className="link-secundario"
              onClick={() => setMostrandoCuenta(true)}
            >
              Mi cuenta
            </button>
            <button type="button" className="link-secundario" onClick={cerrarSesion}>
              Salir
            </button>
          </>
        }
      />

      <CartelAnuncios />
      {perfil.desactivada_en && (
        <p className="mensaje-error">
          Tu cuenta está desactivada, por eso no podés reservar. Escribile al estudio para reactivarla.
        </p>
      )}
      {tarjetaTutorial && (
        <div className="tarjeta-tutorial">
          <span>¿Primera vez? Mirá en un minuto cómo reservar y dejar tus turnos fijos.</span>
          <span className="barra-acciones">
            <button
              type="button"
              onClick={() => {
                cerrarTarjetaTutorial()
                setVerTutorial(true)
              }}
            >
              Ver cómo funciona
            </button>
            <button type="button" className="link-secundario" onClick={cerrarTarjetaTutorial}>
              Ahora no
            </button>
          </span>
        </div>
      )}
      <RetornoPago perfil={perfil} onPerfilActualizado={onPerfilActualizado} />
      <EncuestaClase />
      <AvisoPromocion turnos={promovidas} onEntendido={entenderPromociones} />
      <AvisoPago perfil={perfil} onComprobante={cargarComprobantes} />
      {comprobantePendiente && (
        <p className="estado-abono estado-abono--pronto">
          Mandaste un comprobante de pago: el estudio lo está revisando.
        </p>
      )}
      <EstadoAbono perfil={perfil} />
      <UltimoPago perfil={perfil} onVerTodos={() => setMostrandoCuenta(true)} />
      <InstalarApp />
      <TarjetaNotificaciones />

      <ContadorClases meses={clasesMes} clasesPorSemana={perfil.clases_por_semana} />

      <nav className="tabs">
        <button
          type="button"
          className={vista === 'mios' ? 'tab activa' : 'tab'}
          onClick={() => setVista('mios')}
        >
          Mis turnos {mios.length > 0 && <span className="pastilla">{mios.length}</span>}
        </button>
        <button
          type="button"
          className={vista === 'disponibles' ? 'tab activa' : 'tab'}
          onClick={() => setVista('disponibles')}
        >
          Turnos disponibles
        </button>
      </nav>

      <main className="contenido">
        {error && <p className="mensaje-error">{error}</p>}
        {aviso && <p className="mensaje-ok">{aviso}</p>}
        {vista === 'mios' && fijas.length > 0 && (
          <div className="mis-fijas">
            <strong>Mis horarios fijos</strong>
            <span className="ayuda">Me anotan sola en cada turno nuevo de estos horarios.</span>
            <ul className="ficha-historial">
              {fijas.map((f) => (
                <li key={f.plantilla_id}>
                  <span>
                    {NOMBRE_DIA[f.dia_semana]} {horaCorta(f.hora)}
                    {f.instructor && <span className="ayuda"> · {f.instructor}</span>}
                  </span>
                  <button type="button" className="link-secundario" onClick={() => sacarFija(f)}>
                    Dejar de ser fija
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {vista === 'mios' && mios.some((t) => t.mi_estado === 'reservada') && (
          <button
            type="button"
            className="link-secundario"
            onClick={() => descargarIcs(mios.filter((t) => t.mi_estado === 'reservada'), 'mis-turnos-forteva')}
          >
            Agregar todos mis turnos al calendario
          </button>
        )}

        {cargando ? (
          <p className="vacio">Cargando turnos...</p>
        ) : lista.length === 0 ? (
          <div className="vacio">
            <p>
              {vista === 'disponibles'
                ? 'Todavía no hay turnos publicados. Consultale al estudio.'
                : 'Todavía no reservaste ningún turno.'}
            </p>
            {vista === 'mios' && (
              <button type="button" onClick={() => setVista('disponibles')}>
                Ver turnos disponibles
              </button>
            )}
          </div>
        ) : (
          <ListaTurnos
            turnos={lista}
            ocupadoId={ocupadoId}
            profesoras={profesoras}
            onVerProfesora={setProfesoraAbierta}
            seriePorTurno={seriePorTurno}
            pendientesFijo={vista === 'mios' ? new Set(fijosPendientes.map((t) => t.id)) : new Set()}
            esPrueba={perfil.estado_cuenta === 'prueba'}
            fijas={new Set(fijas.map((f) => f.plantilla_id))}
            puedeFijar={puedeSerie}
            onFijar={fijarme}
            onReservarSerie={accionSerie}
            onReservar={(t) => accion(t, 'reservar')}
            onCancelar={(t) => accion(t, 'cancelar')}
            onCambiar={setCambiando}
            abrirTodos={vista === 'mios'}
          />
        )}
      </main>

      {mostrandoCuenta && <MiCuenta perfil={perfil} onCerrar={() => setMostrandoCuenta(false)} />}

      {editandoPerfil && (
        <EditarPerfil
          perfil={perfil}
          onCerrar={() => setEditandoPerfil(false)}
          onGuardado={(p) => {
            onPerfilActualizado(p)
            setEditandoPerfil(false)
          }}
        />
      )}

      {pagoRequerido && (
        <ModalPago
          perfil={perfil}
          motivo={pagoRequerido}
          onCerrar={() => setPagoRequerido(false)}
          onComprobante={cargarComprobantes}
        />
      )}

      {cambiando && (
        <CambiarTurno
          actual={cambiando}
          opciones={disponibles.filter((t) => t.id !== cambiando.id && !t.cancelado && !t.mi_estado && Number(t.ocupados) < t.cupo)}
          ocupado={ocupadoId === cambiando.id}
          onConfirmar={(id) => void confirmarCambio(id)}
          onCerrar={() => setCambiando(null)}
        />
      )}

      {limiteSemanal && (
        <AvisoLimiteSemanal clases={perfil.clases_por_semana ?? null} onCerrar={() => setLimiteSemanal(false)} />
      )}

      {verTutorial && <TutorialAlumna onCerrar={() => setVerTutorial(false)} />}

      {ofrecerFija && (
        <PreguntaFija
          fecha={ofrecerFija.fecha}
          hora={ofrecerFija.hora}
          ocupada={ocupadoId === ofrecerFija.id}
          onNo={() => setOfrecerFija(null)}
          onSi={async () => {
            await fijarme(ofrecerFija, false)
            setOfrecerFija(null)
          }}
        />
      )}

      {avisoPrimeraClase && (
        <AvisoPrimeraClase perfil={perfil} onCerrar={() => setAvisoPrimeraClase(false)} />
      )}

      {profesoraAbierta && (
        <ModalProfesora
          profesora={profesoraAbierta}
          fotos={galeria.filter((f) => f.profesora_id === profesoraAbierta.id).map((f) => f.url)}
          onCerrar={() => setProfesoraAbierta(null)}
        />
      )}
    </div>
  )
}

function ListaTurnos({
  turnos,
  ocupadoId,
  profesoras,
  onVerProfesora,
  seriePorTurno,
  pendientesFijo,
  esPrueba,
  fijas,
  puedeFijar,
  onFijar,
  onReservarSerie,
  onReservar,
  onCancelar,
  onCambiar,
  abrirTodos,
}: {
  turnos: TurnoDisponible[]
  ocupadoId: string | null
  profesoras: Profesora[]
  onVerProfesora: (p: Profesora) => void
  seriePorTurno: Map<string, number>
  // Turnos de sus horarios fijos todavía sin confirmar (sin pago): se muestran sin acciones.
  pendientesFijo: Set<string>
  esPrueba: boolean
  fijas: Set<string>
  puedeFijar: boolean
  onFijar: (t: TurnoDisponible) => void
  onReservarSerie: (t: TurnoDisponible) => void
  onReservar: (t: TurnoDisponible) => void
  onCancelar: (t: TurnoDisponible) => void
  onCambiar: (t: TurnoDisponible) => void
  abrirTodos: boolean
}) {
  // "Quedarme fija": solo en turnos que salen de un turno fijo y en los que ya estoy anotada.
  const controlFija = (t: TurnoDisponible, ocupado: boolean) => {
    if (t.mi_estado !== 'reservada' || !t.plantilla_id) return null
    if (fijas.has(t.plantilla_id)) return <span className="etiqueta-fija">Horario fijo</span>
    if (!puedeFijar) return null
    return (
      <button type="button" className="link-secundario" disabled={ocupado} onClick={() => onFijar(t)}>
        Quedarme fija en este horario
      </button>
    )
  }

  // Agrupamos por día para encabezar cada bloque.
  const porDia = new Map<string, TurnoDisponible[]>()
  for (const t of turnos) {
    const arr = porDia.get(t.fecha) ?? []
    arr.push(t)
    porDia.set(t.fecha, arr)
  }

  return (
    <div className="dias-desplegables">
      {[...porDia.entries()].map(([fecha, delDia], indice) => {
        const mios = delDia.filter(
          (t) => !t.cancelado && (t.mi_estado === 'reservada' || t.mi_estado === 'lista_espera'),
        )
        const todoCancelado = delDia.every((t) => t.cancelado)
        const motivoDia = delDia.find((t) => t.motivo_cancelacion)?.motivo_cancelacion
        return (
          <details key={fecha} className="dia-desplegable" open={abrirTodos || indice === 0}>
            <summary>
              <span className="dia-desplegable-titulo">{encabezadoDiaCorto(fecha)}</span>
              <span className="dia-desplegable-resumen">
                {todoCancelado ? (
                  <span className="etiqueta-feriado">{motivoDia || 'Sin clases'}</span>
                ) : mios.length > 0 ? (
                  <span className="etiqueta-fija">
                    {mios.some((t) => t.mi_estado === 'reservada') ? 'Anotada' : 'En espera'}{' '}
                    {mios.map((t) => horaCorta(t.hora)).join(', ')}
                  </span>
                ) : (
                  `${delDia.length} horario${delDia.length === 1 ? '' : 's'}`
                )}
              </span>
            </summary>
            <ul className="lista-turnos">
              {delDia.map((t) => {
                const libres = Math.max(0, t.cupo - Number(t.ocupados))
                const ocupado = ocupadoId === t.id
                if (t.cancelado) {
                  return (
                    <li key={t.id} className="fila-turno fila-turno--cancelado">
                      <div className="fila-turno-info">
                        <span className="turno-hora">{horaCorta(t.hora)}</span>
                        <span className="turno-detalle">
                          {t.motivo_cancelacion || 'Sin clase'}
                          {t.mi_estado === 'reservada' ? ' · tu turno quedó sin efecto' : ''}
                        </span>
                      </div>
                    </li>
                  )
                }
                const sinTiempo = t.mi_estado === 'reservada' && faltanMenosDe(t.fecha, t.hora, HORAS_LIMITE_CANCELAR)
                return (
                  <li key={t.id} className="fila-turno">
                    <div className="fila-turno-info">
                      <span className="turno-hora">{horaCorta(t.hora)}</span>
                      <span className="turno-detalle">
                        {t.mi_estado === 'lista_espera'
                          ? 'En lista de espera'
                          : libres > 0
                            ? `${libres} lugar${libres === 1 ? '' : 'es'}`
                            : 'Completo'}
                      </span>
                      {esPrueba && t.mi_estado === 'reservada' && <span className="etiqueta-prueba">Clase de prueba</span>}
                      {t.instructor &&
                        (() => {
                          const ficha = profesoras.find((p) => p.id === t.instructora_id)
                          return ficha ? (
                            <button
                              type="button"
                              className="turno-profesora turno-profesora--ficha"
                              onClick={() => onVerProfesora(ficha)}
                            >
                              Profesora: {t.instructor}
                            </button>
                          ) : (
                            <span className="turno-profesora">Profesora: {t.instructor}</span>
                          )
                        })()}
                      {t.nota && <span className="turno-nota">{t.nota}</span>}
                    </div>

                    <div className="fila-turno-acciones">
                      {pendientesFijo.has(t.id) ? (
                        <span className="etiqueta-fija">Tu horario fijo · todavía sin lugar para vos</span>
                      ) : sinTiempo ? (
                        <span className="ayuda">No se puede cancelar (faltan menos de {HORAS_LIMITE_CANCELAR} h)</span>
                      ) : t.mi_estado ? (
                        <>
                          {t.mi_estado === 'reservada' && (
                            <button type="button" disabled={ocupado} onClick={() => onCambiar(t)}>
                              Cambiar
                            </button>
                          )}
                          <button type="button" className="btn-fantasma" disabled={ocupado} onClick={() => onCancelar(t)}>
                            {ocupado ? '...' : t.mi_estado === 'lista_espera' ? 'Salir de la espera' : 'Cancelar'}
                          </button>
                        </>
                      ) : (
                        <button type="button" disabled={ocupado} onClick={() => onReservar(t)}>
                          {ocupado ? '...' : libres > 0 ? 'Reservar' : 'Anotarme en espera'}
                        </button>
                      )}
                      {t.mi_estado === 'reservada' && <AgregarAlCalendario turno={t} />}
                      {controlFija(t, ocupado)}
                      {!t.mi_estado && (seriePorTurno.get(t.id) ?? 0) >= 2 && (
                        <button
                          type="button"
                          className="link-secundario"
                          disabled={ocupado}
                          onClick={() => onReservarSerie(t)}
                        >
                          Reservar los {seriePorTurno.get(t.id)} {diaSemanaPlural(t.fecha)} de {nombreMes(t.fecha)}
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </details>
        )
      })}
    </div>
  )
}
