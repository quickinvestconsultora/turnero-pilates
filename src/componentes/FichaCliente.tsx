import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { ItemHistorial, Observacion, Perfil } from '../tipos'
import {
  actualizarRol,
  agregarObservacion,
  borrarObservacion,
  borrarPago,
  ETIQUETA_CONCEPTO,
  ETIQUETA_MEDIO,
  listarHistorial,
  listarObservaciones,
  listarPagos,
} from '../servicios/clientes'
import type { Pago } from '../servicios/clientes'
import DocumentosAlumna from './DocumentosAlumna'
import EditarDatosAlumna from './EditarDatosAlumna'
import PagoManual from './PagoManual'
import BotonRecibo from './BotonRecibo'
import ComprobanteDePago from './ComprobanteDePago'
import { proximoCumple } from '../cumple'
import FotoAlumna from './FotoAlumna'
import { fechaCorta, horaCorta, hoyIso } from '../fechas'
import { sumarUnMes } from '../cuenta'
import TurnosDeAlumna from './TurnosDeAlumna'
import TurnosComoClienta from './TurnosComoClienta'
import CambiosDelMes from './CambiosDelMes'
import { fijasDeAlumna, sacarTodasLasFijas } from '../servicios/fijas'
import { desactivarAlumna, fijarClasesPorSemana, fijarVencimiento, ingresoDeAlumna, reactivarAlumna } from '../servicios/clientes'
import type { FijaDeAlumna } from '../servicios/fijas'

const formatoPesos = (n: number) =>
  n.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })

const ETIQUETA_ASISTENCIA = { asistio: 'Asistió', ausente: 'Faltó' } as const

// Edad en años a partir de 'YYYY-MM-DD' (null si no hay fecha).
function edadDe(nacimiento: string | null): number | null {
  if (!nacimiento) return null
  const [y, m, d] = nacimiento.split('-').map(Number)
  const hoy = new Date()
  let edad = hoy.getFullYear() - y
  if (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d)) edad -= 1
  return edad >= 0 ? edad : null
}

// Ficha completa de una alumna para el estudio: lo que ella cargó en "Mis
// datos" (solo lectura), su historial de asistencia y las observaciones
// internas, que la alumna nunca ve. La profesora (paraProfesora) ve lo mismo,
// pero no puede cambiar roles y solo borra las observaciones que escribió ella.
export default function FichaCliente({
  cliente,
  onCambio,
  paraProfesora = false,
  miId,
}: {
  cliente: Perfil
  onCambio: () => void
  paraProfesora?: boolean
  miId?: string
}) {
  const [historial, setHistorial] = useState<ItemHistorial[] | null>(null)
  const [pagos, setPagos] = useState<Pago[] | null>(null)
  const [cargandoPago, setCargandoPago] = useState(false)
  const [editandoDatos, setEditandoDatos] = useState(false)
  const [verTodo, setVerTodo] = useState(false)
  const [observaciones, setObservaciones] = useState<Observacion[]>([])
  const [cargando, setCargando] = useState(true)
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [fijas, setFijas] = useState<FijaDeAlumna[] | null>(null)
  const [avisoFijas, setAvisoFijas] = useState('')
  const [sacandoFijas, setSacandoFijas] = useState(false)
  // Sube cuando una acción en bloque cambia los turnos, para que el resumen se vuelva a cargar.
  const [versionTurnos, setVersionTurnos] = useState(0)
  // Pantalla de turnos "como la clienta".
  const [comoClienta, setComoClienta] = useState(false)
  const [ingreso, setIngreso] = useState<{ ultimoIngreso: string | null; borradoEl: string | null } | null>(null)

  const cargar = useCallback(async () => {
    try {
      setObservaciones(await listarObservaciones(cliente.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las observaciones.')
    } finally {
      setCargando(false)
    }
  }, [cliente.id])

  useEffect(() => {
    cargar()
  }, [cargar])

  useEffect(() => {
    listarHistorial(cliente.id)
      .then(setHistorial)
      .catch((e) =>
        setError(e instanceof Error ? e.message : 'No se pudo cargar el historial.'),
      )
  }, [cliente.id])

  useEffect(() => {
    if (paraProfesora) return
    listarPagos(cliente.id)
      .then(setPagos)
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudieron cargar los pagos.'))
  }, [cliente.id, paraProfesora, cliente.al_dia_hasta])

  useEffect(() => {
    if (paraProfesora) return
    fijasDeAlumna(cliente.id)
      .then(setFijas)
      .catch(() => setFijas(null))
  }, [cliente.id, paraProfesora])

  const quitarTodasLasFijas = async () => {
    const nombre = `${cliente.nombre} ${cliente.apellido}`.trim()
    if (!window.confirm(`¿Sacarle a ${nombre} todos sus turnos fijos? Dejan de anotarla solos.`)) return
    const tambien = window.confirm(
      'También se la puede bajar de los turnos que ya tiene anotados en esos horarios (de hoy en adelante).\n\nAceptar = bajarla de esos turnos. Cancelar = dejarle los turnos que ya tiene.',
    )
    setError('')
    setAvisoFijas('')
    setSacandoFijas(true)
    try {
      const r = await sacarTodasLasFijas(cliente.id, tambien)
      setAvisoFijas(
        `Se le sacaron ${r.fijas} turno${r.fijas === 1 ? '' : 's'} fijo${r.fijas === 1 ? '' : 's'}` +
          (tambien ? ` y se la bajó de ${r.turnos} turno${r.turnos === 1 ? '' : 's'} ya publicado${r.turnos === 1 ? '' : 's'}.` : '.'),
      )
      setFijas(await fijasDeAlumna(cliente.id))
      setVersionTurnos((v) => v + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron sacar los turnos fijos.')
    } finally {
      setSacandoFijas(false)
    }
  }

  const darDeBaja = async () => {
    const nombre = `${cliente.nombre} ${cliente.apellido}`.trim()
    if (
      !window.confirm(
        `¿Desactivar a ${nombre}?\n\nSe le sacan todos los turnos fijos y se la baja de todos los turnos que todavía no pasaron (también de la lista de espera), y no va a poder reservar hasta que la reactives. Su ficha, pagos e historial quedan como están.\n\nSi pasan 6 meses sin que entre a la app, su cuenta se borra sola (los pagos quedan en las finanzas).`,
      )
    ) {
      return
    }
    setError('')
    setAvisoFijas('')
    setSacandoFijas(true)
    try {
      const r = await desactivarAlumna(cliente.id)
      setAvisoFijas(
        `${nombre} quedó desactivada: ${r.fijas} turno${r.fijas === 1 ? '' : 's'} fijo${r.fijas === 1 ? '' : 's'} sacado${r.fijas === 1 ? '' : 's'} y ${r.turnos} turno${r.turnos === 1 ? '' : 's'} liberado${r.turnos === 1 ? '' : 's'}.`,
      )
      setFijas(await fijasDeAlumna(cliente.id))
      setVersionTurnos((v) => v + 1)
      onCambio()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo desactivar.')
    } finally {
      setSacandoFijas(false)
    }
  }

  const reactivar = async () => {
    setError('')
    setAvisoFijas('')
    setSacandoFijas(true)
    try {
      await reactivarAlumna(cliente.id)
      setAvisoFijas('Listo: la cuenta quedó activa de nuevo.')
      onCambio()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo reactivar.')
    } finally {
      setSacandoFijas(false)
    }
  }

  useEffect(() => {
    if (paraProfesora) return
    ingresoDeAlumna(cliente.id)
      .then(setIngreso)
      .catch(() => setIngreso(null))
  }, [cliente.id, cliente.desactivada_en, paraProfesora])

  const recargarPagos = () => {
    listarPagos(cliente.id)
      .then(setPagos)
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudieron cargar los pagos.'))
  }

  const quitarPago = async (p: Pago) => {
    if (!window.confirm('¿Borrar este pago del historial? No cambia el estado de la alumna.')) return
    setError('')
    try {
      await borrarPago(p.id)
      setPagos((lista) => (lista ?? []).filter((x) => x.id !== p.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo borrar el pago.')
    }
  }

  const convertirEnProfesora = async () => {
    const nombre = `${cliente.nombre} ${cliente.apellido}`.trim()
    if (
      !window.confirm(
        `¿Convertir a ${nombre} en profesora?\n\nVa a dejar de reservar turnos como alumna y va a poder crear y manejar los suyos.`,
      )
    ) {
      return
    }
    setError('')
    try {
      await actualizarRol(cliente.id, 'instructora')
      onCambio()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el rol.')
    }
  }

  const proximo = proximoCumple(cliente.fecha_nacimiento)
  const cumpleCerca = proximo && proximo.dias <= 14 ? proximo : null

  const asistio = historial?.filter((h) => h.asistencia === 'asistio').length ?? 0
  const falto = historial?.filter((h) => h.asistencia === 'ausente').length ?? 0
  const sinMarcar = (historial?.length ?? 0) - asistio - falto
  const ultima = historial?.find((h) => h.asistencia === 'asistio')
  const visibles = historial ? (verTodo ? historial : historial.slice(0, 8)) : []

  const agregar = async (e: FormEvent) => {
    e.preventDefault()
    if (!texto.trim()) return
    setError('')
    setGuardando(true)
    try {
      await agregarObservacion(cliente.id, texto)
      setTexto('')
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setGuardando(false)
    }
  }

  const borrar = async (o: Observacion) => {
    if (!window.confirm('¿Borrar esta observación?')) return
    setError('')
    try {
      await borrarObservacion(o.id)
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo borrar.')
    }
  }

  return (
    <div className="ficha-cliente">
      <div className="ficha-cabecera">
        <FotoAlumna ruta={cliente.foto_ruta} nombre={cliente.nombre} tam={64} />
        <div>
          <strong>{`${cliente.nombre} ${cliente.apellido}`.trim()}</strong>
          <span className="ayuda">
            {edadDe(cliente.fecha_nacimiento) !== null
              ? `${edadDe(cliente.fecha_nacimiento)} años`
              : 'Sin fecha de nacimiento'}
          </span>
          {cumpleCerca && (
            <span className="etiqueta-cumple">
              🎂 {cumpleCerca.dias === 0 ? 'Cumple años hoy' : `Cumple años en ${cumpleCerca.dias} día${cumpleCerca.dias === 1 ? '' : 's'}`}
            </span>
          )}
        </div>
        {!paraProfesora && (
          <button
            type="button"
            className="link-secundario ficha-editar"
            onClick={() => setEditandoDatos((v) => !v)}
          >
            {editandoDatos ? 'Cerrar' : 'Editar datos'}
          </button>
        )}
      </div>

      {editandoDatos && !paraProfesora && (
        <EditarDatosAlumna
          alumna={cliente}
          onGuardado={() => {
            setEditandoDatos(false)
            onCambio()
          }}
          onCerrar={() => setEditandoDatos(false)}
        />
      )}

      <dl className="ficha-datos">
        <dt>Objetivo</dt>
        <dd>{cliente.objetivo || 'Sin datos'}</dd>
        <dt>Experiencia previa</dt>
        <dd>{cliente.experiencia_previa || 'Sin datos'}</dd>
        <dt>Lesiones o condiciones</dt>
        <dd>{cliente.lesiones || 'Sin datos'}</dd>
        <dt>Contacto de emergencia</dt>
        <dd>
          {cliente.contacto_emergencia_nombre || cliente.contacto_emergencia_telefono
            ? `${cliente.contacto_emergencia_nombre ?? ''} ${cliente.contacto_emergencia_telefono ?? ''}`.trim()
            : 'Sin datos'}
        </dd>
      </dl>

      {!paraProfesora && <ClasesPorSemana cliente={cliente} onCambio={onCambio} />}

      {!paraProfesora &&
        !cliente.desactivada_en &&
        (comoClienta ? (
          <TurnosComoClienta
            alumnaId={cliente.id}
            nombre={`${cliente.nombre} ${cliente.apellido}`.trim()}
            onCerrar={() => {
              setComoClienta(false)
              setVersionTurnos((v) => v + 1)
              fijasDeAlumna(cliente.id)
                .then(setFijas)
                .catch(() => setFijas(null))
            }}
          />
        ) : (
          <button type="button" onClick={() => setComoClienta(true)}>
            Cargarle turnos (ver como la clienta)
          </button>
        ))}

      {!paraProfesora && !comoClienta && fijas !== null && (
        <>
          <TurnosDeAlumna
            key={versionTurnos}
            alumnaId={cliente.id}
            fijas={fijas}
            onFijasCambio={() => {
              fijasDeAlumna(cliente.id)
                .then(setFijas)
                .catch(() => setFijas(null))
            }}
          />
          {fijas.length > 0 && (
            <button type="button" className="link-peligro" disabled={sacandoFijas} onClick={() => void quitarTodasLasFijas()}>
              {sacandoFijas ? 'Sacando...' : 'Sacarle todos los turnos fijos'}
            </button>
          )}
          {cliente.desactivada_en ? (
            <button type="button" disabled={sacandoFijas} onClick={() => void reactivar()}>
              Reactivar cuenta
            </button>
          ) : (
            <button type="button" className="link-peligro" disabled={sacandoFijas} onClick={() => void darDeBaja()}>
              Desactivar clienta (ya no viene)
            </button>
          )}
          {ingreso && (
            <p className="ayuda">
              Último ingreso a la app:{' '}
              {ingreso.ultimoIngreso ? fechaCorta(ingreso.ultimoIngreso.slice(0, 10)) : 'nunca entró'}.
              {cliente.desactivada_en && ingreso.borradoEl
                ? ` Desactivada${cliente.desactivada_motivo === 'inactividad' ? ' por inactividad' : ''}: se borra sola el ${fechaCorta(ingreso.borradoEl.slice(0, 10))} si no vuelve a entrar.`
                : ''}
            </p>
          )}
          {avisoFijas && <p className="mensaje-ok">{avisoFijas}</p>}
        </>
      )}

      {!paraProfesora && <CambiosDelMes alumnaId={cliente.id} />}

      <h3>Documentos</h3>
      <DocumentosAlumna alumnaId={cliente.id} puedeEditar={!paraProfesora} />

      <h3>Historial de asistencia</h3>
      {historial === null ? (
        <p className="ayuda">Cargando...</p>
      ) : historial.length === 0 ? (
        <p className="ayuda">Todavía no tuvo clases.</p>
      ) : (
        <>
          <p className="ficha-resumen">
            <strong>{asistio}</strong> asistió · <strong>{falto}</strong> faltó ·{' '}
            <strong>{sinMarcar}</strong> sin marcar
            {ultima && ` · Última clase: ${fechaCorta(ultima.fecha)}`}
          </p>
          <ul className="ficha-historial">
            {visibles.map((h) => (
              <li key={h.fecha + h.hora}>
                <span>
                  {fechaCorta(h.fecha)} · {horaCorta(h.hora)}
                </span>
                <span
                  className={`etiqueta-asistencia etiqueta-asistencia--${h.asistencia ?? 'nada'}`}
                >
                  {h.asistencia ? ETIQUETA_ASISTENCIA[h.asistencia] : 'Sin marcar'}
                </span>
              </li>
            ))}
          </ul>
          {historial.length > 8 && (
            <button type="button" className="link-secundario" onClick={() => setVerTodo(!verTodo)}>
              {verTodo ? 'Ver menos' : `Ver las ${historial.length} clases`}
            </button>
          )}
        </>
      )}

      {!paraProfesora && (
        <>
          <h3>Vencimiento</h3>
          <Vencimiento cliente={cliente} onCambio={onCambio} />

          <div className="fila-titulo">
            <h3>Historial de pagos</h3>
            <button type="button" className="link-secundario" onClick={() => setCargandoPago((v) => !v)}>
              {cargandoPago ? 'Cerrar' : '+ Cargar un pago'}
            </button>
          </div>
          {cargandoPago && (
            <PagoManual
              alumna={cliente}
              onRegistrado={() => {
                setCargandoPago(false)
                recargarPagos()
                onCambio()
              }}
              onCerrar={() => setCargandoPago(false)}
            />
          )}
          {pagos === null ? (
            <p className="ayuda">Cargando...</p>
          ) : pagos.length === 0 ? (
            <p className="ayuda">Todavía no hay pagos registrados.</p>
          ) : (
            <ul className="ficha-historial">
              {pagos.map((p) => (
                <li key={p.id}>
                  <span>
                    {new Date(p.creado_en).toLocaleDateString('es-AR')} ·{' '}
                    <strong>{p.monto === null ? 'Sin monto' : formatoPesos(p.monto)}</strong> ·{' '}
                    {ETIQUETA_MEDIO[p.medio]} · {ETIQUETA_CONCEPTO[p.concepto]}
                    {p.nota && <span className="ayuda"> · {p.nota}</span>}
                  </span>
                  <span className="acciones-pago">
                    <ComprobanteDePago
                      pagoId={p.id}
                      alumnaId={cliente.id}
                      ruta={p.comprobante_ruta ?? null}
                      onCambio={recargarPagos}
                      onError={setError}
                    />
                    <BotonRecibo
                      datos={{
                        numero: p.numero,
                        fecha: p.creado_en,
                        alumna: `${cliente.nombre} ${cliente.apellido}`.trim(),
                        dni: cliente.dni,
                        concepto: p.concepto,
                        monto: p.monto,
                        medio: p.medio,
                        abonoHasta: p.abono_hasta,
                      }}
                    />
                    <button type="button" className="link-secundario" onClick={() => quitarPago(p)}>
                      Borrar
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <h3>Observaciones del estudio</h3>
      <form onSubmit={agregar} className="ficha-form">
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={2}
          placeholder="Ej: prefiere clases de la mañana, trae una lesión de rodilla…"
          aria-label="Nueva observación"
        />
        <button type="submit" disabled={guardando || !texto.trim()}>
          {guardando ? 'Guardando...' : 'Agregar'}
        </button>
      </form>

      {error && <p className="mensaje-error">{error}</p>}

      {cargando ? (
        <p className="ayuda">Cargando...</p>
      ) : observaciones.length === 0 ? (
        <p className="ayuda">Todavía no hay observaciones.</p>
      ) : (
        <ul className="ficha-observaciones">
          {observaciones.map((o) => (
            <li key={o.id}>
              <span className="ayuda">
                {new Date(o.creado_en).toLocaleDateString('es-AR', {
                  day: 'numeric',
                  month: 'numeric',
                  year: '2-digit',
                })}
              </span>
              <p>{o.texto}</p>
              {(!paraProfesora || o.autor_id === miId) && (
                <button type="button" className="link-secundario" onClick={() => borrar(o)}>
                  Borrar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!paraProfesora && (
        <details className="ficha-avanzado">
          <summary>Más opciones</summary>
          <p>Si es una profesora del estudio, podés pasarla de alumna a profesora.</p>
          <button type="button" className="boton-mini" onClick={convertirEnProfesora}>
            Convertir en profesora
          </button>
        </details>
      )}
    </div>
  )
}

// Clases por semana de su plan. El tope es por mes (x4): si ya las tiene reservadas, la clienta debe
// cancelar una de ese mes para pedir otra.
function ClasesPorSemana({ cliente, onCambio }: { cliente: Perfil; onCambio: () => void }) {
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const guardar = async (valor: string) => {
    setError('')
    setMensaje('')
    setGuardando(true)
    try {
      await fijarClasesPorSemana(cliente.id, valor ? Number(valor) : null)
      setMensaje('Guardado.')
      onCambio()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="form-caja">
      <label htmlFor={`clases-${cliente.id}`}>Clases por semana de su plan</label>
      <select
        id={`clases-${cliente.id}`}
        value={cliente.clases_por_semana ?? ''}
        disabled={guardando}
        onChange={(e) => void guardar(e.target.value)}
      >
        <option value="">Sin máximo</option>
        {[1, 2, 3, 4, 5, 6, 7].map((n) => (
          <option key={n} value={n}>
            {n} {n === 1 ? 'clase' : 'clases'}
          </option>
        ))}
      </select>
      <p className="ayuda">
        {cliente.clases_por_semana
          ? `Puede tener hasta ${cliente.clases_por_semana * 4} clases por mes, repartidas en las semanas como quiera.`
          : 'Sin máximo: puede reservar las que quiera.'}
      </p>
      {error && <p className="mensaje-error">{error}</p>}
      {mensaje && <p className="mensaje-ok">{mensaje}</p>}
    </div>
  )
}

// Cuándo vence el abono. Se pone solo al registrar un pago del mes; acá se carga o corrige a mano
// (por ejemplo, con la fecha en que empezó: vence un mes después).
function Vencimiento({ cliente, onCambio }: { cliente: Perfil; onCambio: () => void }) {
  const cargada = cliente.abono_fecha_cargada && cliente.al_dia_hasta ? cliente.al_dia_hasta : ''
  const [fecha, setFecha] = useState(cargada)
  const [inicio, setInicio] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const guardar = async () => {
    setError('')
    setMensaje('')
    setGuardando(true)
    try {
      await fijarVencimiento(cliente.id, fecha)
      setMensaje('Vencimiento guardado.')
      onCambio()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="form-caja">
      <p className="ayuda">{cargada ? `Vence el ${fechaCorta(cargada)}.` : 'Todavía no tiene una fecha cargada.'}</p>
      <div className="grilla-campos">
        <div>
          <label htmlFor={`vto-inicio-${cliente.id}`}>Empezó el (opcional)</label>
          <input
            id={`vto-inicio-${cliente.id}`}
            type="date"
            value={inicio}
            onChange={(e) => {
              setInicio(e.target.value)
              if (!e.target.value) return
              // Primer vencimiento que todavía no pasó, contando de a un mes desde que empezó.
              let proximo = sumarUnMes(e.target.value)
              while (proximo < hoyIso()) proximo = sumarUnMes(proximo)
              setFecha(proximo)
            }}
          />
        </div>
        <div>
          <label htmlFor={`vto-fecha-${cliente.id}`}>Vence el</label>
          <input id={`vto-fecha-${cliente.id}`} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
      </div>
      {error && <p className="mensaje-error">{error}</p>}
      {mensaje && <p className="mensaje-ok">{mensaje}</p>}
      <button type="button" disabled={!fecha || guardando} onClick={() => void guardar()}>
        {guardando ? 'Guardando...' : 'Guardar vencimiento'}
      </button>
    </div>
  )
}
