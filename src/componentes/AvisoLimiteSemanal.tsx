// Cartel que sale cuando la clienta ya tiene todas sus clases de la semana y quiere otra (lo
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
        <h2>Ya tenés todas tus clases de esa semana</h2>
        <p className="subtitulo">
          {clases ? (
            <>
              Tu plan es de <strong>{clases === 1 ? '1 clase' : `${clases} clases`} por semana</strong>.{' '}
            </>
          ) : null}
          Para reservar este turno, primero cancelá otro de esa misma semana desde "Mis turnos".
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
