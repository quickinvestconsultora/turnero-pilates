import { useEffect, useState } from 'react'
import type { CambioTurno } from '../tipos'
import { listarCambiosDelMes } from '../servicios/clientes'
import { diaSemanaPlural, fechaCorta, horaCorta, hoyIso, isoLocal, nombreMes } from '../fechas'

// En la ficha, para el estudio: lo que la clienta reservó o canceló por su cuenta este mes.
// Al empezar un mes nuevo la lista arranca vacía.
export default function CambiosDelMes({ alumnaId }: { alumnaId: string }) {
  const [cambios, setCambios] = useState<CambioTurno[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    listarCambiosDelMes(alumnaId)
      .then(setCambios)
      .catch(() => setError(true))
  }, [alumnaId])

  const cancelaciones = cambios?.filter((c) => c.accion === 'cancelo').length ?? 0

  return (
    <>
      <h3>Cambios de {nombreMes(hoyIso())}</h3>
      {error ? (
        <p className="ayuda">No se pudieron cargar los cambios.</p>
      ) : cambios === null ? (
        <p className="ayuda">Cargando...</p>
      ) : cambios.length === 0 ? (
        <p className="ayuda">No hizo cambios este mes.</p>
      ) : (
        <details className="dia-desplegable">
          <summary>
            <span className="dia-desplegable-titulo">
              {cancelaciones} {cancelaciones === 1 ? 'cancelación' : 'cancelaciones'}
            </span>
            <span className="dia-desplegable-resumen">
              {cambios.length} movimiento{cambios.length === 1 ? '' : 's'}
            </span>
          </summary>
          <div className="dia-desplegable-contenido">
            <ul className="ficha-historial">
              {cambios.map((c) => (
                <li key={c.id}>
                  <span>
                    {c.accion === 'dejo_fija'
                      ? `Dejó de ser fija los ${diaSemanaPlural(c.fecha)}`
                      : `${c.accion === 'cancelo' ? 'Canceló' : 'Reservó'} el turno del ${fechaCorta(c.fecha)}`}{' '}
                    · {horaCorta(c.hora)}
                  </span>
                  <span className="ayuda">el {fechaCorta(isoLocal(new Date(c.creado_en)))}</span>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
    </>
  )
}
