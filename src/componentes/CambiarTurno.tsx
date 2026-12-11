import { useState } from 'react'
import type { TurnoDisponible } from '../tipos'
import { diaSemanaPlural, encabezadoDiaCorto, horaCorta } from '../fechas'

// "Cambiar": la alumna elige a qué turno pasar el que ya tiene. Se hace de una vez: recién cuando
// el turno nuevo está asegurado se libera el viejo (si el nuevo se completó, no pierde el suyo).
export default function CambiarTurno({
  actual,
  opciones,
  ocupado,
  onConfirmar,
  onCerrar,
}: {
  actual: TurnoDisponible
  opciones: TurnoDisponible[]
  ocupado: boolean
  onConfirmar: (nuevoId: string) => void
  onCerrar: () => void
}) {
  const [nuevoId, setNuevoId] = useState('')

  return (
    <div className="modal-fondo" onClick={onCerrar}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Cambiar mi turno</h2>
        <p className="subtitulo">
          Hoy tenés el {encabezadoDiaCorto(actual.fecha)} a las {horaCorta(actual.hora)}
          {actual.instructor ? ` con ${actual.instructor}` : ''}. Elegí a cuál lo querés pasar:
        </p>
        {opciones.length === 0 ? (
          <p className="vacio">No hay otros turnos con lugar disponible.</p>
        ) : (
          <select value={nuevoId} onChange={(e) => setNuevoId(e.target.value)} aria-label="Turno nuevo">
            <option value="">Elegí un turno</option>
            {opciones.map((t) => {
              const libres = Math.max(0, t.cupo - Number(t.ocupados))
              return (
                <option key={t.id} value={t.id}>
                  {encabezadoDiaCorto(t.fecha)} · {horaCorta(t.hora)}
                  {t.instructor ? ` · ${t.instructor}` : ''} ({libres} lugar{libres === 1 ? '' : 'es'})
                </option>
              )
            })}
          </select>
        )}
        <p className="ayuda">
          Solo se cambia este turno del {diaSemanaPlural(actual.fecha)}: los demás siguen igual.
        </p>
        <div className="modal-botones">
          <button type="button" disabled={!nuevoId || ocupado} onClick={() => onConfirmar(nuevoId)}>
            {ocupado ? 'Cambiando...' : 'Cambiar turno'}
          </button>
          <button type="button" className="link-secundario" disabled={ocupado} onClick={onCerrar}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}
