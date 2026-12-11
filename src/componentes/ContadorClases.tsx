import { nombreMes } from '../fechas'

// Cuántas clases lleva anotadas cada mes (las que ya tuvo y las que viene), y de cuántas si su plan
// tiene un máximo (clases por semana x 4).
export default function ContadorClases({
  meses,
  clasesPorSemana,
}: {
  meses: { mes: string; usadas: number }[]
  clasesPorSemana: number | null | undefined
}) {
  const maximo = clasesPorSemana ? clasesPorSemana * 4 : null
  if (meses.length === 0) return null

  return (
    <div className="contador-clases" aria-label="Tus clases del mes">
      {meses.map(({ mes, usadas }) => {
        const nombre = nombreMes(`${mes}-01`)
        const porcentaje = maximo ? Math.min(100, Math.round((usadas / maximo) * 100)) : 0
        return (
          <div key={mes} className="contador-clases-mes">
            <span>
              <strong>{nombre.charAt(0).toUpperCase() + nombre.slice(1)}</strong>:{' '}
              {maximo ? `${usadas} de ${maximo} clases` : `${usadas} clase${usadas === 1 ? '' : 's'}`}
            </span>
            {maximo && (
              <span className="contador-barra" aria-hidden="true">
                <span style={{ width: `${porcentaje}%` }} />
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}
