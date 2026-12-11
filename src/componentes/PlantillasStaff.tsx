import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { PlantillaTurno, TurnoConReservas } from '../tipos'
import {
  borrarPlantilla,
  borrarTurnos,
  cambiarPlantillaActiva,
  cancelarTurnos,
  crearPlantilla,
  generarTurnos,
  publicarHorarioNuevo,
  listarPlantillas,
  listarTurnosStaff,
} from '../servicios/agenda'
import { contarFijasPorPlantilla } from '../servicios/fijas'
import { NOMBRE_DIA, fechaCorta, horaCorta, hoyIso } from '../fechas'
import { nombreCompleto } from '../personas'
import { mensajeCancelacion } from '../whatsapp'
import { useRecordado } from '../recordar'
import EnlaceWhatsApp from './EnlaceWhatsApp'
import CampoProfesora from './CampoProfesora'
import AlumnasFijas from './AlumnasFijas'
import type { ValorProfesora } from './CampoProfesora'

// Semana arrancando en lunes, que es lo natural para el estudio.
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0]

// Turnos fijos como listado agrupado por día. Al tocar uno se entra a su detalle: sus
// acciones, sus alumnas fijas y los próximos turnos con quiénes están anotadas.
// instructoraId: cuando la usa una profesora, solo ve y crea sus turnos fijos.
export default function PlantillasStaff({ instructoraId }: { instructoraId?: string }) {
  const [plantillas, setPlantillas] = useState<PlantillaTurno[]>([])
  const [fijas, setFijas] = useState<Record<string, number>>({})
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [seleccion, setSeleccion] = useState<string | null>(null)
  const [mostrarAlta, setMostrarAlta] = useState(false)
  const [vista, setVista] = useRecordado<'listado' | 'tarjetas'>('fijos-vista', 'listado')
  // A quién avisar después de borrar un turno fijo con todos sus turnos.
  const [avisoBorrado, setAvisoBorrado] = useState<Baja | null>(null)
  // Qué pasó al agregar un horario nuevo (cuántos turnos se publicaron).
  const [avisoAlta, setAvisoAlta] = useState('')

  const cargar = useCallback(async () => {
    setError('')
    try {
      const [lista, cuenta] = await Promise.all([
        listarPlantillas(instructoraId),
        contarFijasPorPlantilla().catch(() => ({}) as Record<string, number>),
      ])
      setPlantillas(lista)
      setFijas(cuenta)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los turnos fijos.')
    } finally {
      setCargando(false)
    }
  }, [instructoraId])

  useEffect(() => {
    cargar()
  }, [cargar])

  const porDia = useMemo(
    () =>
      ORDEN_DIAS.map((d) => ({
        dia: d,
        items: plantillas.filter((p) => p.dia_semana === d).sort((a, b) => a.hora.localeCompare(b.hora)),
      })).filter((g) => g.items.length > 0),
    [plantillas],
  )

  const elegido = seleccion ? plantillas.find((p) => p.id === seleccion) ?? null : null

  if (elegido) {
    return (
      <DetalleTurnoFijo
        plantilla={elegido}
        plantillas={plantillas}
        instructoraId={instructoraId}
        onVolver={() => {
          setSeleccion(null)
          cargar()
        }}
        onCambio={cargar}
        onBorrado={(baja) => {
          setAvisoBorrado(baja)
          setSeleccion(null)
          cargar()
        }}
      />
    )
  }

  return (
    <div>
      <div className="fila-titulo">
        <h2>Turnos fijos semanales</h2>
        <div className="barra-acciones">
          <button
            type="button"
            className="link-secundario"
            onClick={() => setVista(vista === 'listado' ? 'tarjetas' : 'listado')}
          >
            {vista === 'listado' ? 'Ver en tarjetas' : 'Ver en listado'}
          </button>
          <button type="button" className="link-secundario" onClick={() => setMostrarAlta((v) => !v)}>
            {mostrarAlta ? 'Cerrar' : '+ Nuevo'}
          </button>
        </div>
      </div>

      <details className="ayuda-plegable">
        <summary>Cómo funcionan los turnos fijos</summary>
        <p className="ayuda">
          Los turnos fijos <strong>quedan para siempre</strong>: se publican solos en la agenda todos los días, hasta
          90 días adelante, hasta que los desactives o los borres. Para sacar una fecha puntual (un feriado),
          cancelá ese turno desde la Agenda; no lo borres, porque se volvería a publicar. Las{' '}
          <strong>alumnas fijas</strong> de cada horario se anotan solas en cada turno nuevo. Tocá un horario para ver
          su detalle.
        </p>
      </details>

      {avisoBorrado && <AvisoBaja baja={avisoBorrado} onCerrar={() => setAvisoBorrado(null)} />}

      {mostrarAlta && (
        <FormAltaPlantilla
          instructoraId={instructoraId}
          onCreada={(mensaje) => {
            setMostrarAlta(false)
            setAvisoAlta(mensaje)
            cargar()
          }}
        />
      )}

      {error && <p className="mensaje-error">{error}</p>}
      {avisoAlta && <p className="mensaje-ok">{avisoAlta}</p>}

      {cargando ? (
        <p className="vacio">Cargando...</p>
      ) : plantillas.length === 0 ? (
        <p className="vacio">Todavía no cargaste ningún turno fijo.</p>
      ) : (
        <div className="lista-fijos">
          {porDia.map((g) => (
            <section key={g.dia} className="grupo-fijo">
              <h3>{NOMBRE_DIA[g.dia]}</h3>
              {vista === 'tarjetas' ? (
                <div className="tarjetas-fijos">
                  {g.items.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={p.activa ? 'tarjeta-fijo' : 'tarjeta-fijo tarjeta-fijo--inactivo'}
                      onClick={() => setSeleccion(p.id)}
                    >
                      <span className="fila-fijo-hora">{horaCorta(p.hora)}</span>
                      <span>{p.instructor ? p.instructor : 'Sin profesora'}</span>
                      <span className="ayuda">
                        cupo {p.cupo}
                        {!instructoraId && ` · ${fijas[p.id] ?? 0} fija${(fijas[p.id] ?? 0) === 1 ? '' : 's'}`}
                        {!p.activa && ' · inactivo'}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
              <ul>
                {g.items.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className={p.activa ? 'fila-fijo' : 'fila-fijo fila-fijo--inactivo'}
                      onClick={() => setSeleccion(p.id)}
                    >
                      <span className="fila-fijo-hora">{horaCorta(p.hora)}</span>
                      <span className="fila-fijo-datos">
                        <span>{p.instructor ? p.instructor : 'Sin profesora'}</span>
                        <span className="ayuda">
                          cupo {p.cupo}
                          {!instructoraId && ` · ${fijas[p.id] ?? 0} alumna${(fijas[p.id] ?? 0) === 1 ? '' : 's'} fija${(fijas[p.id] ?? 0) === 1 ? '' : 's'}`}
                          {!p.activa && ' · inactivo'}
                        </span>
                      </span>
                      <span className="fila-fijo-flecha" aria-hidden="true">
                        ›
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

// Turnos que se cancelaron o borraron y a quién hay que avisarle.
type Baja = {
  cantidad: number
  personas: { nombre: string; primerNombre: string; telefono: string; fecha: string; hora: string }[]
}

function personasDe(turnos: TurnoConReservas[]): Baja['personas'] {
  const personas: Baja['personas'] = []
  for (const t of turnos) {
    for (const r of t.reservas.filter((x) => x.estado === 'reservada')) {
      if (r.perfiles) {
        personas.push({
          nombre: nombreCompleto(r.perfiles),
          primerNombre: r.perfiles.nombre,
          telefono: r.perfiles.telefono,
          fecha: t.fecha,
          hora: t.hora,
        })
      }
    }
    for (const i of t.reservas_invitadas ?? []) {
      personas.push({ nombre: nombreCompleto(i), primerNombre: i.nombre, telefono: i.telefono, fecha: t.fecha, hora: t.hora })
    }
  }
  return personas
}

// Una línea por persona (aunque tenga varios turnos afectados), con el aviso por WhatsApp.
function AvisoBaja({ baja, onCerrar }: { baja: Baja; onCerrar: () => void }) {
  const porPersona = new Map<string, Baja['personas']>()
  for (const p of baja.personas) {
    const clave = `${p.nombre}|${p.telefono}`
    porPersona.set(clave, [...(porPersona.get(clave) ?? []), p])
  }
  return (
    <div className="aviso-cancelacion">
      <p>
        <strong>
          Se dieron de baja {baja.cantidad} turno{baja.cantidad === 1 ? '' : 's'} de este horario.
        </strong>{' '}
        {porPersona.size > 0 ? 'Avisale a cada una por WhatsApp:' : 'No había nadie anotada, no hay a quién avisar.'}
      </p>
      {porPersona.size > 0 && (
        <ul>
          {[...porPersona.entries()].map(([clave, suyos]) => (
            <li key={clave}>
              <span>
                {suyos[0].nombre}{' '}
                <span className="ayuda">
                  · {suyos.length === 1 ? `${fechaCorta(suyos[0].fecha)} ${horaCorta(suyos[0].hora)}` : `${suyos.length} turnos`}
                </span>
              </span>
              {suyos[0].telefono ? (
                <EnlaceWhatsApp
                  telefono={suyos[0].telefono}
                  mensaje={mensajeCancelacion(suyos[0].primerNombre, suyos[0].fecha, suyos[0].hora, 'Ese horario dejó de darse')}
                  etiqueta="Avisar"
                />
              ) : (
                <span className="ayuda">sin celular</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="link-secundario" onClick={onCerrar}>
        Listo, cerrar
      </button>
    </div>
  )
}

// Detalle de un turno fijo: acciones, alumnas fijas y próximos turnos.
function DetalleTurnoFijo({
  plantilla,
  plantillas,
  instructoraId,
  onVolver,
  onCambio,
  onBorrado,
}: {
  plantilla: PlantillaTurno
  plantillas: PlantillaTurno[]
  instructoraId?: string
  onVolver: () => void
  onCambio: () => void
  onBorrado: (baja: Baja) => void
}) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [proximos, setProximos] = useState<TurnoConReservas[] | null>(null)
  // A quién avisar después de cancelar los próximos turnos de este horario.
  const [avisoBaja, setAvisoBaja] = useState<Baja | null>(null)

  const cargarProximos = useCallback(async () => {
    try {
      // Todos los publicados de este horario (se publican hasta 90 días adelante).
      setProximos(await listarTurnosStaff({ desde: hoyIso(), dias: 200, instructoraId, plantillaId: plantilla.id }))
    } catch (e) {
      setProximos([])
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los próximos turnos.')
    }
  }, [plantilla.id, instructoraId])

  useEffect(() => {
    cargarProximos()
  }, [cargarProximos])

  const conManejo = async (fn: () => Promise<void>) => {
    setOcupado(true)
    setError('')
    setAviso('')
    try {
      await fn()
      onCambio()
      await cargarProximos()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la acción.')
    } finally {
      setOcupado(false)
    }
  }

  // Cancela los turnos ya publicados de este horario (los que todavía no pasaron). Las alumnas
  // anotadas los ven como "sin efecto"; los demás dejan de verlos. Arma la lista para avisarles.
  const cancelarProximos = async () => {
    const vigentes = (proximos ?? []).filter((t) => !t.cancelado)
    await cancelarTurnos(vigentes.map((t) => t.id))
    setAvisoBaja({ cantidad: vigentes.length, personas: personasDe(vigentes) })
  }

  // Borra el turno fijo con todo: sus turnos futuros sin nadie se borran, los que tienen gente se
  // cancelan (así la ven como "sin efecto") y después se borra el horario.
  const borrarTodo = async () => {
    const vigentes = (proximos ?? []).filter((t) => !t.cancelado)
    const conGente = vigentes.filter((t) => t.reservas.some((r) => r.estado !== 'cancelada') || (t.reservas_invitadas?.length ?? 0) > 0)
    const vacios = vigentes.filter((t) => !conGente.includes(t))
    await cancelarTurnos(conGente.map((t) => t.id))
    await borrarTurnos(vacios.map((t) => t.id))
    await borrarPlantilla(plantilla.id)
    onBorrado({ cantidad: vigentes.length, personas: personasDe(conGente) })
  }

  const cantidadProximos = (proximos ?? []).filter((t) => !t.cancelado).length
  const anotadasProximas = (proximos ?? [])
    .filter((t) => !t.cancelado)
    .reduce((n, t) => n + t.reservas.filter((r) => r.estado === 'reservada').length + (t.reservas_invitadas?.length ?? 0), 0)

  return (
    <div>
      <button type="button" className="link-secundario" onClick={onVolver}>
        ← Volver al listado
      </button>

      <div className="fila-titulo">
        <h2>
          {NOMBRE_DIA[plantilla.dia_semana]} {horaCorta(plantilla.hora)}
        </h2>
        <span className="turno-detalle">
          {plantilla.instructor ? `Profesora ${plantilla.instructor} · ` : ''}cupo {plantilla.cupo}
          {!plantilla.activa && ' · inactivo'}
        </span>
      </div>

      {error && <p className="mensaje-error">{error}</p>}
      {aviso && <p className="mensaje-ok">{aviso}</p>}

      {avisoBaja && <AvisoBaja baja={avisoBaja} onCerrar={() => setAvisoBaja(null)} />}

      <div className="barra-acciones">
        {(['este-mes', 'mes-que-viene'] as const).map((periodo) => (
          <button
            key={periodo}
            type="button"
            disabled={ocupado}
            onClick={() =>
              conManejo(async () => {
                const creados = await generarTurnos(plantilla.id, periodo)
                setAviso(
                  creados > 0
                    ? `Se publicaron ${creados} turno${creados === 1 ? '' : 's'} en la agenda.`
                    : 'No había turnos nuevos para publicar (ya estaban todos).',
                )
              })
            }
          >
            {periodo === 'este-mes' ? 'Publicar este mes' : 'Publicar mes que viene'}
          </button>
        ))}
        <button
          type="button"
          className="link-secundario"
          disabled={ocupado}
          onClick={() =>
            conManejo(async () => {
              await cambiarPlantillaActiva(plantilla.id, !plantilla.activa)
              if (plantilla.activa && cantidadProximos > 0) {
                const sacar = confirm(
                  `Desactivaste este horario. Tiene ${cantidadProximos} turno${cantidadProximos === 1 ? '' : 's'} publicado${cantidadProximos === 1 ? '' : 's'} y ${anotadasProximas} alumna${anotadasProximas === 1 ? '' : 's'} anotada${anotadasProximas === 1 ? '' : 's'}.\n\n` +
                    '¿Cancelar también esos turnos? Aceptar = se cancelan y te muestro a quién avisar. Cancelar = quedan como están (las alumnas anotadas los conservan y nadie más los puede reservar).',
                )
                if (sacar) await cancelarProximos()
              }
            })
          }
        >
          {plantilla.activa ? 'Desactivar' : 'Activar'}
        </button>
        {!plantilla.activa && cantidadProximos > 0 && (
          <button
            type="button"
            className="link-peligro"
            disabled={ocupado}
            onClick={() => {
              if (!confirm(`¿Cancelar los ${cantidadProximos} turnos publicados de este horario? Las ${anotadasProximas} alumnas anotadas los ven como sin efecto y te muestro a quién avisar.`)) return
              void conManejo(cancelarProximos)
            }}
          >
            Cancelar sus próximos turnos ({cantidadProximos})
          </button>
        )}
        <button
          type="button"
          className="link-peligro"
          disabled={ocupado || proximos === null}
          onClick={async () => {
            if (proximos === null) return
            if (
              !confirm(
                `¿Borrar este turno fijo con TODOS sus turnos?\n\nSe borran el horario, sus alumnas fijas y sus ${cantidadProximos} turno${cantidadProximos === 1 ? '' : 's'} publicado${cantidadProximos === 1 ? '' : 's'}. Hay ${anotadasProximas} anotada${anotadasProximas === 1 ? '' : 's'}: te muestro a quién avisar. No se puede deshacer.`,
              )
            ) {
              return
            }
            setOcupado(true)
            setError('')
            try {
              await borrarTodo()
            } catch (e) {
              setError(e instanceof Error ? e.message : 'No se pudo borrar.')
              setOcupado(false)
            }
          }}
        >
          Borrar todo
        </button>
      </div>

      {!instructoraId && (
        <>
          <h3>Alumnas fijas</h3>
          <AlumnasFijas plantillaId={plantilla.id} plantillas={plantillas} abiertaDesdeElPrincipio />
        </>
      )}

      <h3>Próximos turnos de este horario</h3>
      {proximos === null ? (
        <p className="ayuda">Cargando...</p>
      ) : proximos.length === 0 ? (
        <p className="ayuda">
          Todavía no hay turnos publicados de este horario. Se publican solos todos los días mientras esté activo.
        </p>
      ) : (
        <ul className="lista-proximos">
          {proximos.map((t) => {
            const anotadas = t.reservas.filter((r) => r.estado === 'reservada')
            const espera = t.reservas.filter((r) => r.estado === 'lista_espera')
            const invitadas = t.reservas_invitadas ?? []
            const total = anotadas.length + invitadas.length
            return (
              <li key={t.id}>
                <details>
                  <summary>
                    <span>{fechaCorta(t.fecha)}</span>
                    <span className={total >= t.cupo ? 'hoy-alerta' : 'ayuda'}>
                      {t.cancelado ? 'cancelado' : `${total}/${t.cupo} anotadas`}
                    </span>
                  </summary>
                  {t.cancelado ? (
                    <p className="ayuda">Este turno está cancelado.</p>
                  ) : total === 0 && espera.length === 0 ? (
                    <p className="ayuda">Nadie anotada todavía.</p>
                  ) : (
                    <ul className="ficha-historial">
                      {anotadas.map((r) => (
                        <li key={r.id}>
                          <span>{r.perfiles ? nombreCompleto(r.perfiles) : 'Sin nombre'}</span>
                        </li>
                      ))}
                      {invitadas.map((i) => (
                        <li key={i.id}>
                          <span>
                            {nombreCompleto(i)} <span className="etiqueta-sin-registrar">Sin registrar</span>
                          </span>
                        </li>
                      ))}
                      {espera.map((r) => (
                        <li key={r.id}>
                          <span className="ayuda">
                            En espera: {r.perfiles ? nombreCompleto(r.perfiles) : 'Sin nombre'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function FormAltaPlantilla({
  onCreada,
  instructoraId,
}: {
  onCreada: (mensaje: string) => void
  instructoraId?: string
}) {
  const [dia, setDia] = useState('1')
  const [hora, setHora] = useState('09:00')
  const [cupo, setCupo] = useState('6')
  const [profesora, setProfesora] = useState<ValorProfesora>({})
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const cupoNum = Number(cupo)
    if (!Number.isInteger(cupoNum) || cupoNum < 1) {
      setError('El cupo tiene que ser un número mayor a 0.')
      return
    }
    setEnviando(true)
    try {
      const id = await crearPlantilla({
        dia_semana: Number(dia),
        hora,
        cupo: cupoNum,
        instructor: profesora.instructor,
        instructoraId: instructoraId ?? profesora.instructoraId,
      })
      const nombreDia = NOMBRE_DIA[Number(dia)].toLowerCase()
      let mensaje = `Se guardó el turno fijo de los ${nombreDia} a las ${horaCorta(hora)}.`
      try {
        const r = await publicarHorarioNuevo(id, Number(dia))
        mensaje += ` Se publicaron ${r.creados} turno${r.creados === 1 ? '' : 's'} en la agenda.`
        if (r.ocupadas > 0) {
          mensaje += ` En ${r.ocupadas} fecha${r.ocupadas === 1 ? '' : 's'} no se pudo crear porque ya había otro turno a esa hora: la sala es una sola.`
        }
      } catch {
        mensaje += ' Quedó guardado, pero no se pudieron publicar los turnos: tocá "Publicar este mes" en su detalle.'
      }
      onCreada(mensaje)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="form-caja" onSubmit={enviar}>
      <div className="grilla-campos">
        <div>
          <label htmlFor="pl-dia">Día</label>
          <select id="pl-dia" value={dia} onChange={(e) => setDia(e.target.value)}>
            {ORDEN_DIAS.map((d) => (
              <option key={d} value={d}>
                {NOMBRE_DIA[d]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pl-hora">Hora</label>
          <input
            id="pl-hora"
            type="time"
            value={hora}
            onChange={(e) => setHora(e.target.value)}
            required
          />
        </div>
        <div>
          <label htmlFor="pl-cupo">Cupo</label>
          <input
            id="pl-cupo"
            type="number"
            min={1}
            value={cupo}
            onChange={(e) => setCupo(e.target.value)}
            required
          />
        </div>
        {!instructoraId && <CampoProfesora id="pl-profesora" onCambio={setProfesora} />}
      </div>

      {error && <p className="mensaje-error">{error}</p>}
      <button type="submit" disabled={enviando}>
        {enviando ? 'Guardando...' : 'Agregar turno fijo'}
      </button>
    </form>
  )
}
