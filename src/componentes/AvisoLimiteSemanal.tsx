// Cartel que sale cuando la clienta ya tiene todas sus clases del mes y quiere otra (lo
// controla el trigger limite_semanal, en supabase/schema.sql).
export default function AvisoLimiteSemanal({
  clases,
  onCerrar,
}: {
  clases: number | null
  onCerrar: () => void
}) {
  return (
    <div className="modal-fondo" onClick={onCerrar}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Ya tenés todas tus clases de ese mes</h2>
        <p className="subtitulo">
          {clases ? (
            <>
              Tu plan es de <strong>{clases === 1 ? '1 clase' : `${clases} clases`} por semana</strong>, o sea{' '}
              <strong>{clases * 4} por mes</strong>, que podés repartir en las semanas como quieras.{' '}
            </>
          ) : null}
          Si querés venir en este horario en lugar de otro del mismo mes, andá a "Mis turnos" y tocá "Cambiar" en
          el que quieras mover.
        </p>
        <p className="ayuda">La lista de espera también cuenta como una clase.</p>
        <div className="modal-botones">
          <button type="button" onClick={onCerrar}>
            Entendido
          </button>
        </div>
      </div>
    </div>
  )
}
