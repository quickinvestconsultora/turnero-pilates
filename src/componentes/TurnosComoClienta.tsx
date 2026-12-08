import { useCallback, useEffect, useState } from 'react'
import type { TurnoConReservas } from '../tipos'
import { agregarAlumnaATurno, listarTurnosStaff, quitarReserva } from '../servicios/agenda'
import { dejarFija, fijarAlumna, fijasDeAlumna } from '../servicios/fijas'
import { diaSemanaPlural, encabezadoDiaCorto, horaCorta, hoyIso, yaPaso } from '../fechas'

// El estudio maneja los turnos de una clienta como si fuera ella (para quien no usa la app): los
// mismos días desplegables, anotar, sacar y dejar fijo.
export default function TurnosComoClienta({
  alumnaId,
  nombre,
  onCerrar,
}: {
  alumnaId: string
  nombre: string
  onCerrar: () => void
}) {
  const [turnos, setTurnos] = useState<TurnoConReservas[] | null>(null)
  const [fijas, setFijas] = useState<Set<string>>(new Set())
  const [ocupadoId, setOcupadoId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    try {
      const [lista, suyas] = await Promise.all([listarTurnosStaff({ desde: hoyIso() }), fijasDeAlumna(alumnaId)])
      setTurnos(lista.filter((t) => !yaPaso(t.fecha, t.hora)))
      setFijas(new Set(suyas.map((f) => f.plantilla_id)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los turnos.')
      setTurnos([])
    }
  }, [alumnaId])

  useEffect(() => {
    void cargar()
  }, [cargar])

  const conManejo = async (turnoId: string, fn: () => Promise<string>) => {
    setError('')
    setAviso('')
    setOcupadoId(turnoId)
    try {
      setAviso(await fn())
      await cargar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la acción.')
    } finally {
      setOcupadoId(null)
    }
  }

  const fijar = async (t: TurnoConReservas) => {
    const n = await fijarAlumna(alumnaId, t.plantilla_id as string)
    return `Quedó fija los ${diaSemanaPlural(t.fecha)} a las ${horaCorta(t.hora)}${n > 0 ? ` y se la anotó en ${n} turno${n === 1 ? '' : 's'} más` : ''}.`
  }

  const anotar = (t: TurnoConReservas) =>
    conManejo(t.id, async () => {
      await agregarAlumnaATurno(t.id, alumnaId)
      if (
        t.plantilla_id &&
        !fijas.has(t.plantilla_id) &&
        window.confirm(`Anotada. ¿Dejarlo fijo todos los ${diaSemanaPlural(t.fecha)} a las ${horaCorta(t.hora)}?`)
      ) {
        return fijar(t)
      }
      return `Anotada el ${encabezadoDiaCorto(t.fecha)} a las ${horaCorta(t.hora)}.`
    })

  const porDia = new Map<string, TurnoConReservas[]>()
  for (const t of turnos ?? []) porDia.set(t.fecha, [...(porDia.get(t.fecha) ?? []), t])
  const suyaEn = (t: TurnoConReservas) =>
    t.reservas.find((r) => r.alumno_id === alumnaId && r.estado !== 'cancelada')

  return (
    <div className="como-clienta">
      <div className="fila-titulo">
        <h2>Turnos de {nombre}</h2>
        <button type="button" onClick={onCerrar}>
          Listo
        </button>
      </div>
      <p className="ayuda">Tocá un día y anotala. Si ya está anotada, podés sacarla o dejarle el horario fijo.</p>

      {error && <p className="mensaje-error">{error}</p>}
      {aviso && <p className="mensaje-ok">{aviso}</p>}

      {turnos === null ? (
        <p className="vacio">Cargando turnos...</p>
      ) : turnos.length === 0 ? (
        <p className="vacio">No hay turnos publicados.</p>
      ) : (
        <div className="dias-desplegables">
          {[...porDia.entries()].map(([fecha, delDia]) => {
            const suyos = delDia.filter(suyaEn)
            return (
              <details key={fecha} className="dia-desplegable">
                <summary>
                  <span className="dia-desplegable-titulo">{encabezadoDiaCorto(fecha)}</span>
                  <span className="dia-desplegable-resumen">
                    {suyos.length > 0 ? (
                      <span className="etiqueta-fija">Anotada {suyos.map((t) => horaCorta(t.hora)).join(', ')}</span>
                    ) : (
                      `${delDia.length} horario${delDia.length === 1 ? '' : 's'}`
                    )}
                  </span>
                </summary>
                <ul className="lista-turnos">
                  {delDia.map((t) => {
                    const suya = suyaEn(t)
                    const ocupados =
                      t.reservas.filter((r) => r.estado === 'reservada').length + (t.reservas_invitadas?.length ?? 0)
                    const libres = Math.max(0, t.cupo - ocupados)
                    const ocupado = ocupadoId === t.id
                    return (
                      <li key={t.id} className="fila-turno">
                        <div className="fila-turno-info">
                          <span className="turno-hora">{horaCorta(t.hora)}</span>
                          <span className="turno-detalle">
                            {suya?.estado === 'lista_espera'
                              ? 'En lista de espera'
                              : libres > 0
                                ? `${libres} lugar${libres === 1 ? '' : 'es'}`
                                : 'Completo'}
                          </span>
                          {t.instructor && <span className="turno-profesora">Profesora: {t.instructor}</span>}
                        </div>
                        <div className="fila-turno-acciones">
                          {suya ? (
                            <button
                              type="button"
                              className="btn-fantasma"
                              disabled={ocupado}
                              onClick={() =>
                                void conManejo(t.id, async () => {
                                  await quitarReserva(suya.id)
                                  return 'La sacaste de ese turno.'
                                })
                              }
                            >
                              {ocupado ? '...' : 'Sacar'}
                            </button>
                          ) : (
                            <button type="button" disabled={ocupado || libres === 0} onClick={() => void anotar(t)}>
                              {ocupado ? '...' : 'Anotar'}
                            </button>
                          )}
                          {suya &&
                            t.plantilla_id &&
                            (fijas.has(t.plantilla_id) ? (
                              <button
                                type="button"
                                className="boton-mini boton-fija boton-fija--si"
                                disabled={ocupado}
                                onClick={() => {
                                  if (!window.confirm('¿Sacarle lo fijo? Sigue anotada en los turnos que ya tiene.')) return
                                  void conManejo(t.id, async () => {
                                    await dejarFija(alumnaId, t.plantilla_id as string)
                                    return 'Ya no es fija en ese horario.'
                                  })
                                }}
                              >
                                Fija ✓
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="boton-mini boton-fija"
                                disabled={ocupado}
                                onClick={() => void conManejo(t.id, () => fijar(t))}
                              >
                                Dejar fija
                              </button>
                            ))}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </details>
            )
          })}
        </div>
      )}
    </div>
  )
}
